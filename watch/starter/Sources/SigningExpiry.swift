import Foundation

/// When the install profile this build was signed with runs out: 7 days after signing on a free Apple account.
/// Nil when the build carries none (the simulator, or a store build).
enum SigningExpiry {
    static func daysLeft(now: Date = .now) -> Int? {
        guard let expires else { return nil }
        return Calendar.current.dateComponents([.day], from: now, to: expires).day
    }

    /// Read once: the profile can't change while the app runs.
    private static let expires: Date? = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let text = String(data: data, encoding: .isoLatin1),
              let start = text.range(of: "<?xml"),
              let end = text.range(of: "</plist>", range: start.upperBound..<text.endIndex)
        else { return nil }
        let xml = Data(text[start.lowerBound..<end.upperBound].utf8)
        let plist = try? PropertyListSerialization.propertyList(from: xml, format: nil) as? [String: Any]
        return plist?["ExpirationDate"] as? Date
    }()
}
