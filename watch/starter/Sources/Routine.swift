import WatchKit

/// One step of a routine: its name on screen, how long it lasts, the tap that marks its start,
/// and optional ticks inside it every `tickEvery` seconds.
struct Cue: Hashable {
    var name: String
    var seconds: Double
    var haptic: WKHapticType
    var tickEvery: Double?
}

/// The cues, repeated `rounds` times. Every tap the watch plays comes from `taps()`.
struct Routine {
    struct Step {
        let start: Double
        let cue: Cue
        let round: Int
    }

    var name: String
    var cues: [Cue]
    var rounds: Int

    private var roundCount: Int { max(rounds, 1) }
    var totalSeconds: Double { cues.reduce(0) { $0 + $1.seconds } * Double(roundCount) }

    func steps() -> [Step] {
        var at = 0.0
        var out: [Step] = []
        for round in 1...roundCount {
            for cue in cues {
                out.append(Step(start: at, cue: cue, round: round))
                at += cue.seconds
            }
        }
        return out
    }

    func step(at elapsed: Double) -> Step? {
        guard elapsed < totalSeconds else { return nil }
        return steps().last { $0.start <= elapsed }
    }

    /// Seconds from the start, and the tap to play then. Ends with a success tap.
    func taps() -> [(at: Double, haptic: WKHapticType)] {
        var out: [(at: Double, haptic: WKHapticType)] = []
        for step in steps() {
            out.append((step.start, step.cue.haptic))
            if let every = step.cue.tickEvery, every > 0 {
                var tick = every
                while tick < step.cue.seconds - 0.01 {
                    out.append((step.start + tick, .click))
                    tick += every
                }
            }
        }
        out.append((totalSeconds, .success))
        return out
    }

    /// A made-up example: three rounds of 20 seconds on, 10 seconds off, with a tick every 5 seconds while on.
    static let example = Routine(
        name: "Intervals",
        cues: [
            Cue(name: "Go", seconds: 20, haptic: .start, tickEvery: 5),
            Cue(name: "Rest", seconds: 10, haptic: .stop),
        ],
        rounds: 3
    )
}
