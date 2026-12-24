import UIKit
import Capacitor
import StoreKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AppViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // A search result or a link can be what launches the app.
        connectionOptions.userActivities.forEach { OpenRequests.shared.send(searchResult: $0) }
        connectionOptions.urlContexts.forEach { OpenRequests.shared.send(link: $0.url) }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        if URLContexts.contains(where: { OpenRequests.shared.send(link: $0.url) }) { return }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if OpenRequests.shared.send(searchResult: userActivity) { return }
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// The app's web view controller: Capacitor's, plus the app's own small native plugins.
class AppViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RatingPlugin())
        bridge?.registerPluginInstance(GameCenterPlugin())
        bridge?.registerPluginInstance(SearchPlugin())
        bridge?.registerPluginInstance(SpeechPlugin())
        if #available(iOS 16.4, *) { BodyExplorerShortcuts.updateAppShortcutParameters() }
    }
}

/// `Rating.request()` asks iOS to show the App Store rating prompt. iOS decides whether it actually appears (at most
/// three times a year, never in TestFlight); the app adds its own rules on top (app/rating.ts).
@objc(RatingPlugin)
class RatingPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "RatingPlugin"
    let jsName = "Rating"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise)]

    @objc func request(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else { call.resolve(); return }
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve()
        }
    }
}
