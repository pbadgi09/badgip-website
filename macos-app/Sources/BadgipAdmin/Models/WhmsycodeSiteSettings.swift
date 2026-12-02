import Foundation

/// Mirrors whmsycode.com-website's root `site.json` 1:1 — the site-wide
/// chrome (nav brand, footer, default support email) plus the homepage hero
/// and section intros, shared by every page via `content.js`.
struct WhmsycodeSiteSettings: Codable, Equatable {
    var navBrand: String = "WHMSYCODE"
    var footerCopyright: String = ""
    var supportEmail: String = ""
    var hero: WhmsycodeHomepageHero = WhmsycodeHomepageHero()
    var heroImage: String = ""
    var favicon: String = ""
    var ogImage: String = ""
    /// Heading + short intro shown above the "Why WHMSYCODE" section.
    var whyUsTitle: String = ""
    var whyUsIntro: String = ""
    /// Short intro shown under the "Apps" section heading.
    var appsIntro: String = ""
    /// The homepage's "Why WHMSYCODE" cards — reuses WhmsycodeFeature (same
    /// icon/title/description shape as an app's Features list).
    var whyUs: [WhmsycodeFeature] = []

    init() {}

    private enum CodingKeys: String, CodingKey {
        case navBrand, footerCopyright, supportEmail, hero, heroImage,
             favicon, ogImage, whyUsTitle, whyUsIntro, appsIntro, whyUs
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        navBrand = try c.decodeIfPresent(String.self, forKey: .navBrand) ?? "WHMSYCODE"
        footerCopyright = try c.decodeIfPresent(String.self, forKey: .footerCopyright) ?? ""
        supportEmail = try c.decodeIfPresent(String.self, forKey: .supportEmail) ?? ""
        hero = try c.decodeIfPresent(WhmsycodeHomepageHero.self, forKey: .hero) ?? WhmsycodeHomepageHero()
        heroImage = try c.decodeIfPresent(String.self, forKey: .heroImage) ?? ""
        favicon = try c.decodeIfPresent(String.self, forKey: .favicon) ?? ""
        ogImage = try c.decodeIfPresent(String.self, forKey: .ogImage) ?? ""
        whyUsTitle = try c.decodeIfPresent(String.self, forKey: .whyUsTitle) ?? ""
        whyUsIntro = try c.decodeIfPresent(String.self, forKey: .whyUsIntro) ?? ""
        appsIntro = try c.decodeIfPresent(String.self, forKey: .appsIntro) ?? ""
        whyUs = try c.decodeIfPresent([WhmsycodeFeature].self, forKey: .whyUs) ?? []
    }
}

struct WhmsycodeHomepageHero: Codable, Equatable {
    var eyebrow: String = ""
    var headlineLine1: String = ""
    var headlineLine2: String = ""
    var subtitle: String = ""

    init() {}

    private enum CodingKeys: String, CodingKey {
        case eyebrow, headlineLine1, headlineLine2, subtitle
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        eyebrow = try c.decodeIfPresent(String.self, forKey: .eyebrow) ?? ""
        headlineLine1 = try c.decodeIfPresent(String.self, forKey: .headlineLine1) ?? ""
        headlineLine2 = try c.decodeIfPresent(String.self, forKey: .headlineLine2) ?? ""
        subtitle = try c.decodeIfPresent(String.self, forKey: .subtitle) ?? ""
    }
}
