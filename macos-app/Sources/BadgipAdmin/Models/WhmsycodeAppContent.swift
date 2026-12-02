import Foundation

/// Mirrors a whmsycode.com app page's `content.json`. Privacy lives in a
/// separate `<slug>/privacy/content.json` (see `WhmsycodePrivacyContent`),
/// not embedded here — matching the live site's per-app privacy-folder
/// convention.
struct WhmsycodeAppContent: Codable, Equatable {
    var title: String = ""
    var eyebrow: String = ""
    var heroTitleLine1: String = ""
    var heroTitleLine2: String = ""
    var subtitle: String = ""
    var appStoreUrl: String = ""
    var googlePlayUrl: String = ""
    var heroImage: String = ""
    var ogImage: String = ""
    /// Screenshot image paths, rendered as the horizontal strip by renderApp.
    var screenshots: [String] = []
    var features: [WhmsycodeFeature] = []
    var supportEmail: String = ""
    /// Link to this app's standalone privacy page, e.g. "/<slug>/privacy".
    var privacyUrl: String = ""

    init() {}

    private enum CodingKeys: String, CodingKey {
        case title, eyebrow, heroTitleLine1, heroTitleLine2, subtitle,
             appStoreUrl, googlePlayUrl, heroImage, ogImage, screenshots,
             features, supportEmail, privacyUrl
    }

    // Defensive decoding — hand-built content.json files legitimately omit
    // keys (e.g. no Google Play URL), and synthesized Decodable would throw.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        eyebrow = try c.decodeIfPresent(String.self, forKey: .eyebrow) ?? ""
        heroTitleLine1 = try c.decodeIfPresent(String.self, forKey: .heroTitleLine1) ?? ""
        heroTitleLine2 = try c.decodeIfPresent(String.self, forKey: .heroTitleLine2) ?? ""
        subtitle = try c.decodeIfPresent(String.self, forKey: .subtitle) ?? ""
        appStoreUrl = try c.decodeIfPresent(String.self, forKey: .appStoreUrl) ?? ""
        googlePlayUrl = try c.decodeIfPresent(String.self, forKey: .googlePlayUrl) ?? ""
        heroImage = try c.decodeIfPresent(String.self, forKey: .heroImage) ?? ""
        ogImage = try c.decodeIfPresent(String.self, forKey: .ogImage) ?? ""
        screenshots = try c.decodeIfPresent([String].self, forKey: .screenshots) ?? []
        features = try c.decodeIfPresent([WhmsycodeFeature].self, forKey: .features) ?? []
        supportEmail = try c.decodeIfPresent(String.self, forKey: .supportEmail) ?? ""
        privacyUrl = try c.decodeIfPresent(String.self, forKey: .privacyUrl) ?? ""
    }
}
