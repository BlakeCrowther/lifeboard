import SwiftUI
import WatchKit

/// Plays a routine's taps inside an extended runtime session, so they keep coming with the screen off and the wrist
/// down. The session type is WKBackgroundModes in project.yml. A session can only start while the app is active.
@MainActor
final class CueSession: NSObject, ObservableObject, WKExtendedRuntimeSessionDelegate {
    @Published private(set) var startedAt: Date?
    @Published private(set) var problem: String?
    private(set) var routine = Routine.example
    private var session: WKExtendedRuntimeSession?
    private var timers: [Timer] = []

    var running: Bool { startedAt != nil }

    func start(_ routine: Routine) {
        stop()
        self.routine = routine
        problem = nil
        let session = WKExtendedRuntimeSession()
        session.delegate = self
        self.session = session
        session.start()
    }

    func stop() {
        session?.invalidate()
        finish()
    }

    private func finish() {
        timers.forEach { $0.invalidate() }
        timers = []
        session = nil
        startedAt = nil
    }

    private func scheduleTaps() {
        let now = Date()
        startedAt = now
        for tap in routine.taps() {
            schedule(at: now.addingTimeInterval(tap.at)) { WKInterfaceDevice.current().play(tap.haptic) }
        }
        schedule(at: now.addingTimeInterval(routine.totalSeconds + 1)) { [weak self] in self?.stop() }
    }

    private func schedule(at date: Date, _ action: @escaping @MainActor () -> Void) {
        let timer = Timer(fire: date, interval: 0, repeats: false) { _ in MainActor.assumeIsolated(action) }
        RunLoop.main.add(timer, forMode: .common)
        timers.append(timer)
    }

    nonisolated func extendedRuntimeSessionDidStart(_ extendedRuntimeSession: WKExtendedRuntimeSession) {
        Task { @MainActor in self.scheduleTaps() }
    }

    nonisolated func extendedRuntimeSessionWillExpire(_ extendedRuntimeSession: WKExtendedRuntimeSession) {
        Task { @MainActor in WKInterfaceDevice.current().play(.stop) }
    }

    nonisolated func extendedRuntimeSession(
        _ extendedRuntimeSession: WKExtendedRuntimeSession,
        didInvalidateWith reason: WKExtendedRuntimeSessionInvalidationReason,
        error: (any Error)?
    ) {
        let message = error?.localizedDescription
        Task { @MainActor in
            if let message { self.problem = message }
            self.finish()
        }
    }
}
