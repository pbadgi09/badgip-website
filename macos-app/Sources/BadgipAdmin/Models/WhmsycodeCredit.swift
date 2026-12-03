import Foundation

/// One credit line on a whmsycode.com app page, e.g. "Logo by: Person A"
/// where the prefix ("Logo by:") is plain text and the name ("Person A") is a
/// link to `href`. `id` is local-only (not part of content.json) so SwiftUI
/// list editing has a stable identity without the JSON schema needing an id
/// field — same pattern as `WhmsycodeFeature`.
struct WhmsycodeCredit: Identifiable, Codable, Equatable {
    var id = UUID()
    var prefix: String = ""
    var name: String = ""
    var href: String = ""

    private enum CodingKeys: String, CodingKey {
        case prefix, name, href
    }
}
