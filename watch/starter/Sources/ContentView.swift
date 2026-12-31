import SwiftUI

struct ContentView: View {
    @ObservedObject var session: CueSession
    @AppStorage(Reminders.onKey) private var remindersOn = false

    var body: some View {
        if let start = session.startedAt {
            running(since: start)
        } else {
            idle
        }
    }

    private func running(since start: Date) -> some View {
        TimelineView(.periodic(from: start, by: 1)) { context in
            let elapsed = context.date.timeIntervalSince(start)
            let routine = session.routine
            let step = routine.step(at: elapsed)
            VStack(spacing: 8) {
                Text(step?.cue.name ?? "Done").font(.title2)
                if let step {
                    Text("Round \(step.round) of \(routine.rounds)").foregroundStyle(.secondary)
                }
                Text(Duration.seconds(max(0, routine.totalSeconds - elapsed)).formatted(.time(pattern: .minuteSecond)))
                    .monospacedDigit()
                Button("Stop", role: .destructive) { session.stop() }
            }
        }
    }

    private var idle: some View {
        ScrollView {
            VStack(spacing: 10) {
                Button("Start \(session.routine.name)") { session.start() }
                Toggle("Reminders", isOn: $remindersOn)
                    .onChange(of: remindersOn) { _, on in
                        Task { if !(await Reminders.apply(on)) { remindersOn = false } }
                    }
                if let problem = session.problem {
                    Text(problem).font(.footnote).foregroundStyle(.red)
                }
                if let days = SigningExpiry.daysLeft() {
                    Text(days < 1 ? "Expires today. Refresh it from your Mac." : "Expires in \(days) days")
                        .font(.footnote)
                        .foregroundStyle(days <= 2 ? .orange : .secondary)
                }
            }
        }
    }
}
