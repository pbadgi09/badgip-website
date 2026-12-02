import Foundation

/// Mirrors a whmsycode.com app's standalone `<slug>/privacy/content.json`,
/// consumed by `content.js`'s `renderLegal("privacy")`. Kept separate from
/// `WhmsycodeAppContent` so each app's privacy page lives in its own folder —
/// the live site's convention.
struct WhmsycodePrivacyContent: Codable, Equatable {
    var supportEmail: String = ""
    var privacy: WhmsycodeLegalDocument = WhmsycodeLegalDocument()

    init() {}

    init(supportEmail: String, privacy: WhmsycodeLegalDocument) {
        self.supportEmail = supportEmail
        self.privacy = privacy
    }

    private enum CodingKeys: String, CodingKey { case supportEmail, privacy }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        supportEmail = try c.decodeIfPresent(String.self, forKey: .supportEmail) ?? ""
        privacy = try c.decodeIfPresent(WhmsycodeLegalDocument.self, forKey: .privacy) ?? WhmsycodeLegalDocument()
    }
}
