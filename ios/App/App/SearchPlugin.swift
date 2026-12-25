import Capacitor
import CoreSpotlight
import UniformTypeIdentifiers

/// What was asked for outside the web app (a search result, a Siri or Shortcuts action, a link): "daily", a game mode,
/// "organ:heart", "set:arm-muscles" or "structure:FMA9611". app/open.ts opens it. Requests that come before the web
/// app is there, such as the one that launched the app, wait here. Main queue only.
final class OpenRequests {
    static let shared = OpenRequests()
    private var waiting: String?
    private weak var plugin: SearchPlugin?

    func send(_ target: String) {
        if let plugin = plugin { plugin.open(target) } else { waiting = target }
    }

    /// Passes on a tapped search result; false if the activity is something else.
    @discardableResult
    func send(searchResult activity: NSUserActivity) -> Bool {
        guard activity.activityType == CSSearchableItemActionType,
              let target = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String else { return false }
        send(target)
        return true
    }

    /// Whatever the app is asked to continue with: a search result, or a link to the website that belongs to the app.
    @discardableResult
    func send(activity: NSUserActivity) -> Bool {
        if activity.activityType == NSUserActivityTypeBrowsingWeb, let url = activity.webpageURL { return send(link: url) }
        return send(searchResult: activity)
    }

    /// Passes on a link of the app's own: bodyexplorer://daily, bodyexplorer://organ/heart, bodyexplorer://set/arm-muscles, bodyexplorer://join/K7QF.
    /// False if it is some other link. app/open.ts ignores anything it doesn't know.
    @discardableResult
    func send(link url: URL) -> Bool {
        // An invitation to a live room: https://bodyexplorer.net/j/K7QF (Associated Domains).
        if url.scheme?.lowercased() == "https", url.host?.lowercased() == "bodyexplorer.net" {
            let path = url.pathComponents.filter { $0 != "/" }
            guard path.count == 2, path[0] == "j" else { return false }
            send("join:" + path[1])
            return true
        }
        guard url.scheme?.lowercased() == "bodyexplorer", let place = url.host else { return false }
        send(([place] + url.pathComponents.filter { $0 != "/" }).joined(separator: ":"))
        return true
    }

    func attach(_ plugin: SearchPlugin) {
        self.plugin = plugin
        if let target = waiting {
            waiting = nil
            plugin.open(target)
        }
    }
}

/// iPhone search for the web app (app/spotlight.ts). iOS keeps the list on the phone; nothing is sent anywhere.
@objc(SearchPlugin)
class SearchPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "SearchPlugin"
    let jsName = "AppSearch"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "index", returnType: CAPPluginReturnPromise)]

    /// A named list remembers a "client state" with its contents: the version of the entries it holds.
    private let list = CSSearchableIndex(name: "atlas")

    override func load() {
        DispatchQueue.main.async { OpenRequests.shared.attach(self) }
    }

    func open(_ target: String) {
        // Kept until the web app listens.
        notifyListeners("open", data: ["target": target], retainUntilConsumed: true)
    }

    @objc func index(_ call: CAPPluginCall) {
        guard CSSearchableIndex.isIndexingAvailable(), let version = call.getString("version"),
              let entries = call.getArray("items", [String: Any].self) else { call.reject("unavailable"); return }
        let language = call.getString("language")
        let state = Data(version.utf8)
        list.fetchLastClientState { [list] last, _ in
            if last == state { call.resolve(["changed": false]); return }
            // Emptied first, and marked as unfinished: if the app is closed halfway, the next launch starts again.
            list.beginBatch()
            list.deleteAllSearchableItems(completionHandler: nil)
            list.endBatch(withClientState: Data("unfinished".utf8)) { error in
                if let error = error { call.reject(error.localizedDescription); return }
                list.beginBatch()
                list.indexSearchableItems(entries.compactMap { SearchPlugin.item($0, language: language) }, completionHandler: nil)
                list.endBatch(withClientState: state) { error in
                    if let error = error { call.reject(error.localizedDescription) } else { call.resolve(["changed": true]) }
                }
            }
        }
    }

    private static func item(_ entry: [String: Any], language: String?) -> CSSearchableItem? {
        guard let id = entry["id"] as? String, let title = entry["title"] as? String else { return nil }
        let about = CSSearchableItemAttributeSet(contentType: .text)
        about.title = title
        about.displayName = title
        about.contentDescription = entry["text"] as? String
        about.keywords = entry["keywords"] as? [String]
        about.rankingHint = entry["rank"] as? NSNumber
        about.languages = language.map { [$0] }
        let item = CSSearchableItem(uniqueIdentifier: id, domainIdentifier: id.components(separatedBy: ":").first, attributeSet: about)
        // The default is a month; the list only changes with the app or its language.
        item.expirationDate = .distantFuture
        return item
    }
}
