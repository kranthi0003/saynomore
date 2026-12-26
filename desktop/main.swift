import AppKit
import WebKit

@MainActor
final class Desktop: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let smoke = CommandLine.arguments.contains("--smoke-test")
    private let server = Process()
    private let input = Pipe()
    private let output = Pipe()
    private var window: NSWindow!
    private var origin: URL?
    private var stopping = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        let resources = Bundle.main.resourceURL!
        let files = FileManager.default
        let data = smoke ? files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            : files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Say No More")
        server.executableURL = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("node")
        server.arguments = [resources.appendingPathComponent("server.mjs").path]
        server.environment = [
            "HOST": "127.0.0.1", "PORT": "0", "SNM_DESKTOP": "1", "DATA_DIR": data.path,
            "WEB_DIR": resources.appendingPathComponent("web").path, "HOME": files.homeDirectoryForCurrentUser.path,
        ]
        server.standardInput = input
        server.standardOutput = output
        server.terminationHandler = { _ in
            DispatchQueue.main.async { self.fail("The local server stopped unexpectedly. Restart Say No More.") }
        }
        do {
            try server.run()
        } catch {
            fail(error.localizedDescription)
            return
        }
        // The server writes its loopback address only after it owns the port.
        let reader = output.fileHandleForReading
        DispatchQueue.global().async {
            let bytes = reader.availableData
            DispatchQueue.main.async {
                guard let url = URL(string: String(decoding: bytes, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)),
                      url.scheme == "http", url.host == "127.0.0.1", url.port != nil else {
                    self.fail("Could not start the local server.")
                    return
                }
                self.show(url)
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) {
            if self.origin == nil || self.smoke { self.fail("Startup timed out.") }
        }
    }

    private func show(_ url: URL) {
        origin = url
        let menu = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quit Say No More", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(withTitle: "Say No More", action: nil, keyEquivalent: "").submenu = appMenu
        let edit = NSMenu(title: "Edit")
        for (title, key) in [("Undo", "z"), ("Cut", "x"), ("Copy", "c"), ("Paste", "v"), ("Select All", "a")] {
            let action = title == "Select All" ? "selectAll:" : title.lowercased() + ":"
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        menu.addItem(withTitle: "Edit", action: nil, keyEquivalent: "").submenu = edit
        NSApp.mainMenu = menu
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1080, height: 760),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Say No More"
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 375, height: 500)
        window.appearance = NSAppearance(named: .darkAqua)
        window.center()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: window.contentView!.bounds, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        window.contentView = web
        if !smoke {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }
        web.load(URLRequest(url: url))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if smoke { checkSetup(webView) }
    }

    private func checkSetup(_ web: WKWebView) {
        web.evaluateJavaScript("document.querySelector('h1')?.textContent ?? ''") { result, error in
            if let error = error { self.fail(error.localizedDescription); return }
            if result as? String == "Create a password" {
                print("Say No More: native WebKit loaded setup from the bundled server")
                self.stop()
                exit(0)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.checkSetup(web) }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && url.scheme == "blob" {
            decisionHandler(.download)
        } else if url.scheme == origin?.scheme && url.host == origin?.host && url.port == origin?.port {
            decisionHandler(.allow)
        } else {
            if url.scheme == "https" && action.navigationType == .linkActivated { NSWorkspace.shared.open(url) }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if (error as NSError).code != NSURLErrorCancelled { NSAlert(error: error).runModal() }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "Confirm")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { result in completionHandler(result == .alertFirstButtonReturn) }
    }

    private func fail(_ message: String) {
        if stopping { return }
        stop()
        if smoke { fputs(message + "\n", stderr); exit(1) }
        let alert = NSAlert()
        alert.messageText = "Say No More"
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }

    private func stop() {
        stopping = true
        input.fileHandleForWriting.closeFile()
        if server.isRunning { server.terminate(); server.waitUntilExit() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { if !stopping { stop() } }
}

@main
struct Launcher {
    @MainActor static func main() {
        umask(0o077)
        let app = NSApplication.shared
        let desktop = Desktop()
        app.delegate = desktop
        app.setActivationPolicy(desktop.smoke ? .accessory : .regular)
        withExtendedLifetime(desktop) { app.run() }
    }
}
