import SwiftUI
import WatchKit

/// Plays a routine's taps inside an extended runtime session, so they keep coming with the screen off and the wrist
/// down. The session type is WKBackgroundModes in project.yml. A session can only start while the app is active.
@MainActor
final class CueSession: NSObject, ObservableObject, WKExtendedRuntimeSessionDelegate {
    @Published private(set) var startedAt: Date?
    @Published private(set) var problem: String?
    let routine = Routine.example
    private var session: WKExtendedRuntimeSession?
    private var timer: Timer?

    func start() {
        stop()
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
        timer?.invalidate()
        timer = nil
        session = nil
        startedAt = nil
    }

    /// One timer at a time: it plays a tap, then sets itself for the next one, and stops after the last.
    private func play(_ taps: ArraySlice<(at: Double, haptic: WKHapticType)>, from start: Date) {
        guard let tap = taps.first else { return stop() }
        let next = Timer(fire: start.addingTimeInterval(tap.at), interval: 0, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                WKInterfaceDevice.current().play(tap.haptic)
                self?.play(taps.dropFirst(), from: start)
            }
        }
        RunLoop.main.add(next, forMode: .common)
        timer = next
    }

    nonisolated func extendedRuntimeSessionDidStart(_ extendedRuntimeSession: WKExtendedRuntimeSession) {
        Task { @MainActor in
            guard extendedRuntimeSession === self.session else { return }
            let now = Date()
            self.startedAt = now
            self.play(self.routine.taps()[...], from: now)
        }
    }

    nonisolated func extendedRuntimeSessionWillExpire(_ extendedRuntimeSession: WKExtendedRuntimeSession) {
        Task { @MainActor in
            guard extendedRuntimeSession === self.session else { return }
            WKInterfaceDevice.current().play(.stop)
        }
    }

    nonisolated func extendedRuntimeSession(
        _ extendedRuntimeSession: WKExtendedRuntimeSession,
        didInvalidateWith reason: WKExtendedRuntimeSessionInvalidationReason,
        error: (any Error)?
    ) {
        let message = error?.localizedDescription
        Task { @MainActor in
            // A session stop() or a new start() replaced: its late callback must not end the current one.
            guard extendedRuntimeSession === self.session else { return }
            if let message { self.problem = message }
            self.finish()
        }
    }
}
