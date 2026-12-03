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
    /// Optional repo link — renders a "View on GitHub" pill alongside the
    /// store badges when set.
    var githubUrl: String = ""
    /// Optional app logo (path), shown above the eyebrow on the app page hero.
    var logo: String = ""
    var heroImage: String = ""
    var ogImage: String = ""
    /// Screenshot image paths, rendered as the horizontal strip by renderApp.
    var screenshots: [String] = []
    var features: [WhmsycodeFeature] = []
    /// Optional path to an uploaded Markdown file (e.g. "/<slug>/how-it-works.md")
    /// rendered in the page's collapsible "How it works" section.
    var howItWorksUrl: String = ""
    /// Optional "Logo by: Person A"-style credit lines shown above the footer.
    var credits: [WhmsycodeCredit] = []
    var supportEmail: String = ""
    /// Link to this app's standalone privacy page, e.g. "/<slug>/privacy".
    var privacyUrl: String = ""

    init() {}

    private enum CodingKeys: String, CodingKey {
        case title, eyebrow, heroTitleLine1, heroTitleLine2, subtitle,
             appStoreUrl, googlePlayUrl, githubUrl, logo, heroImage, ogImage,
             screenshots, features, howItWorksUrl, credits, supportEmail,
             privacyUrl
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
        githubUrl = try c.decodeIfPresent(String.self, forKey: .githubUrl) ?? ""
        logo = try c.decodeIfPresent(String.self, forKey: .logo) ?? ""
        heroImage = try c.decodeIfPresent(String.self, forKey: .heroImage) ?? ""
        ogImage = try c.decodeIfPresent(String.self, forKey: .ogImage) ?? ""
        screenshots = try c.decodeIfPresent([String].self, forKey: .screenshots) ?? []
        features = try c.decodeIfPresent([WhmsycodeFeature].self, forKey: .features) ?? []
        howItWorksUrl = try c.decodeIfPresent(String.self, forKey: .howItWorksUrl) ?? ""
        credits = try c.decodeIfPresent([WhmsycodeCredit].self, forKey: .credits) ?? []
        supportEmail = try c.decodeIfPresent(String.self, forKey: .supportEmail) ?? ""
        privacyUrl = try c.decodeIfPresent(String.self, forKey: .privacyUrl) ?? ""
    }
}
