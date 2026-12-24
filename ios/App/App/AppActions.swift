import AppIntents

// Siri, Shortcuts and the Action button: today's challenge, a game, or an organ. Each opens the app and passes on what to
// open (OpenRequests, app/open.ts). Texts are in Localizable.strings, the sentences for Siri in AppShortcuts.strings;
// app/actions.test.ts checks that every language has them all.

@available(iOS 16.4, *)
struct DailyChallengeIntent: AppIntent {
    static var title: LocalizedStringResource = "Daily challenge"
    static var description = IntentDescription("Opens today’s five structures.")
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        OpenRequests.shared.send("daily")
        return .result()
    }
}

/// The raw values are the app's own names for the modes (app/play/engine.ts).
@available(iOS 16.4, *)
enum GameChoice: String, AppEnum {
    case rush, survival, find, name

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Game"
    static var caseDisplayRepresentations: [GameChoice: DisplayRepresentation] = [
        .rush: "Rush",
        .survival: "Survival",
        .find: "Find it",
        .name: "Name it"
    ]
}

@available(iOS 16.4, *)
struct PlayGameIntent: AppIntent {
    static var title: LocalizedStringResource = "Play a game"
    static var description = IntentDescription("Starts an anatomy game on the 3D body.")
    static var openAppWhenRun = true

    @Parameter(title: "Game", default: .rush)
    var game: GameChoice

    @MainActor
    func perform() async throws -> some IntentResult {
        OpenRequests.shared.send(game.rawValue)
        return .result()
    }
}

/// The raw values are the app's own names for the organ rooms (app/rooms/registry.ts).
@available(iOS 16.4, *)
enum OrganChoice: String, AppEnum {
    case heart, eye, ear, kidney, lungs

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Organ"
    static var caseDisplayRepresentations: [OrganChoice: DisplayRepresentation] = [
        .heart: "Heart",
        .eye: "Eye",
        .ear: "Ear",
        .kidney: "Kidney",
        .lungs: "Lungs"
    ]
}

@available(iOS 16.4, *)
struct ExploreOrganIntent: AppIntent {
    static var title: LocalizedStringResource = "Explore an organ"
    static var description = IntentDescription("Goes inside an organ, down to its cells.")
    static var openAppWhenRun = true

    @Parameter(title: "Organ", requestValueDialog: "Which organ?")
    var organ: OrganChoice

    @MainActor
    func perform() async throws -> some IntentResult {
        OpenRequests.shared.send("organ:" + organ.rawValue)
        return .result()
    }
}

/// Ready to use without setting anything up: in Siri, in search and in the Shortcuts app.
@available(iOS 16.4, *)
struct BodyExplorerShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: DailyChallengeIntent(),
            phrases: [
                "Start the daily challenge in \(.applicationName)",
                "Play today’s challenge in \(.applicationName)"
            ],
            shortTitle: "Daily challenge",
            systemImageName: "calendar"
        )
        AppShortcut(
            intent: PlayGameIntent(),
            phrases: [
                "Play a game in \(.applicationName)",
                "Play \(\.$game) in \(.applicationName)"
            ],
            shortTitle: "Play a game",
            systemImageName: "gamecontroller"
        )
        AppShortcut(
            intent: ExploreOrganIntent(),
            phrases: [
                "Explore an organ in \(.applicationName)",
                "Explore \(\.$organ) in \(.applicationName)"
            ],
            shortTitle: "Explore an organ",
            systemImageName: "heart"
        )
    }
}
