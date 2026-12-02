import Foundation

/// One entry in whmsycode.com-website's root `apps/manifest.json`, which
/// drives that site's homepage app grid.
struct WhmsycodeManifestEntry: Identifiable, Codable, Equatable {
    var slug: String = ""
    var title: String = ""
    var tagline: String = ""
    var icon: String = ""
    /// 16:9 banner used by the homepage hero rotator when 2+ apps exist.
    var banner: String = ""
    /// Short meta chip on the app card, e.g. "iOS · Photo & Video".
    var meta: String = ""

    var id: String { slug }

    init(slug: String = "", title: String = "", tagline: String = "",
         icon: String = "", banner: String = "", meta: String = "") {
        self.slug = slug
        self.title = title
        self.tagline = tagline
        self.icon = icon
        self.banner = banner
        self.meta = meta
    }

    private enum CodingKeys: String, CodingKey {
        case slug, title, tagline, icon, banner, meta
    }

    // Defensive decoding: synthesized Decodable throws on any missing key, but
    // older/hand-built manifests may omit the newer fields.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        slug = try c.decodeIfPresent(String.self, forKey: .slug) ?? ""
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        tagline = try c.decodeIfPresent(String.self, forKey: .tagline) ?? ""
        icon = try c.decodeIfPresent(String.self, forKey: .icon) ?? ""
        banner = try c.decodeIfPresent(String.self, forKey: .banner) ?? ""
        meta = try c.decodeIfPresent(String.self, forKey: .meta) ?? ""
    }
}
