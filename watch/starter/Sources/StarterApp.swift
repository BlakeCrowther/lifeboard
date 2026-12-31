import SwiftUI
import UserNotifications
import WatchKit

@main
struct StarterApp: App {
    @WKApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        WindowGroup { ContentView(session: delegate.session) }
    }
}

/// Owns the one cue session and starts it when a reminder is tapped.
@MainActor
final class AppDelegate: NSObject, WKApplicationDelegate, UNUserNotificationCenterDelegate {
    let session = CueSession()
    /// A reminder was tapped before the app was active; a session can only start once it is.
    private var startWhenActive = false

    func applicationDidFinishLaunching() {
        UNUserNotificationCenter.current().delegate = self
        // Reschedule from the times built into this install, so a reinstall with new times takes effect.
        if UserDefaults.standard.bool(forKey: Reminders.onKey) {
            Task { if !(await Reminders.apply(true)) { UserDefaults.standard.set(false, forKey: Reminders.onKey) } }
        }
    }

    func applicationDidBecomeActive() {
        guard startWhenActive else { return }
        startWhenActive = false
        session.start()
    }

    private func startFromReminder() {
        if WKApplication.shared().applicationState == .active {
            session.start()
        } else {
            startWhenActive = true
        }
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        guard response.notification.request.content.categoryIdentifier == Reminders.category else { return }
        await MainActor.run { self.startFromReminder() }
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }
}
