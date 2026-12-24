import Capacitor
import GameKit

/// Game Center for the web app (app/play/gamecenter.ts): sign-in, scores, leaderboards, photos and achievements.
/// Nothing is stored or sent anywhere except to Apple's Game Center.
@objc(GameCenterPlugin)
class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GameCenterPlugin"
    let jsName = "GameCenter"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submit", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "photo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "award", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "challenge", returnType: CAPPluginReturnPromise)
    ]

    // All of these are only touched on the main queue.
    private var waiting: [CAPPluginCall] = []
    private var handlerSet = false
    private var players: [String: GKPlayer] = [:]
    /// Receives "play this" requests from the Games app (iOS 26); GameKit keeps only a weak reference.
    private var activityListener: AnyObject?

    private func answerSignIn() {
        let me = GKLocalPlayer.local
        var result: [String: Any] = ["signedIn": me.isAuthenticated]
        if me.isAuthenticated { result["name"] = me.displayName }
        if let region = Locale.current.regionCode { result["region"] = region.uppercased() }
        if #available(iOS 26.0, *) {
            result["challenges"] = me.isAuthenticated
            if me.isAuthenticated && activityListener == nil {
                let listener = ActivityListener { [weak self] id in
                    // Kept until the web app listens: the request can be what launched the app.
                    self?.notifyListeners("activity", data: ["id": id], retainUntilConsumed: true)
                }
                activityListener = listener
                me.register(listener)
            }
        }
        let calls = waiting
        waiting = []
        calls.forEach { $0.resolve(result) }
    }

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.waiting.append(call)
            // iOS keeps the handler and calls it again on its own whenever the account changes.
            if self.handlerSet {
                self.answerSignIn()
                return
            }
            self.handlerSet = true
            GKLocalPlayer.local.authenticateHandler = { [weak self] controller, _ in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    if let controller = controller {
                        self.bridge?.viewController?.present(controller, animated: true)
                        return
                    }
                    self.answerSignIn()
                }
            }
        }
    }

    @objc func submit(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated, let score = call.getInt("score"),
              let boards = call.getArray("boards", String.self) else { call.reject("not ready"); return }
        GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local, leaderboardIDs: boards) { error in
            if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
        }
    }

    private func describe(_ entry: GKLeaderboard.Entry) -> [String: Any] {
        let player = entry.player
        players[player.gamePlayerID] = player
        return [
            "id": player.gamePlayerID,
            "rank": entry.rank,
            "name": player.displayName,
            "score": entry.score,
            "me": player.gamePlayerID == GKLocalPlayer.local.gamePlayerID
        ]
    }

    @objc func load(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated, let board = call.getString("board") else { call.reject("not ready"); return }
        let scope: GKLeaderboard.PlayerScope = call.getString("scope") == "friends" ? .friendsOnly : .global
        let count = max(1, min(100, call.getInt("count") ?? 50))
        GKLeaderboard.loadLeaderboards(IDs: [board]) { boards, error in
            guard let leaderboard = boards?.first else {
                call.reject(error?.localizedDescription ?? "no leaderboard")
                return
            }
            leaderboard.loadEntries(for: scope, timeScope: .allTime, range: NSRange(location: 1, length: count)) { mine, entries, total, error in
                if let error = error {
                    call.reject(error.localizedDescription)
                    return
                }
                DispatchQueue.main.async {
                    var result: [String: Any] = ["entries": (entries ?? []).map { self.describe($0) }, "total": total]
                    if let mine = mine { result["me"] = self.describe(mine) }
                    call.resolve(result)
                }
            }
        }
    }

    @objc func photo(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let id = call.getString("id"), let player = self.players[id] else { call.resolve([:]); return }
            player.loadPhoto(for: .small) { image, _ in
                guard let data = image?.jpegData(compressionQuality: 0.8) else { call.resolve([:]); return }
                call.resolve(["url": "data:image/jpeg;base64," + data.base64EncodedString()])
            }
        }
    }

    @objc func award(_ call: CAPPluginCall) {
        guard GKLocalPlayer.local.isAuthenticated, let ids = call.getArray("ids", String.self) else { call.reject("not ready"); return }
        let achievements = ids.map { id -> GKAchievement in
            let achievement = GKAchievement(identifier: id)
            achievement.percentComplete = 100
            // The app shows its own badge screen.
            achievement.showsCompletionBanner = false
            return achievement
        }
        GKAchievement.report(achievements) { error in
            if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
        }
    }

    /// Opens Apple's sheet for challenging friends to a round (iOS 26).
    @objc func challenge(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard #available(iOS 26.0, *), GKLocalPlayer.local.isAuthenticated, let id = call.getString("id") else {
                call.reject("unavailable")
                return
            }
            GKAccessPoint.shared.trigger(challengeDefinitionID: id, handler: nil)
            call.resolve()
        }
    }
}

@available(iOS 26.0, *)
private final class ActivityListener: NSObject, GKLocalPlayerListener {
    private let open: (String) -> Void

    init(open: @escaping (String) -> Void) {
        self.open = open
    }

    func player(_ player: GKPlayer, wantsToPlay activity: GKGameActivity, completionHandler: @escaping (Bool) -> Void) {
        let id = activity.activityDefinition.identifier
        DispatchQueue.main.async {
            self.open(id)
            completionHandler(true)
        }
    }
}
