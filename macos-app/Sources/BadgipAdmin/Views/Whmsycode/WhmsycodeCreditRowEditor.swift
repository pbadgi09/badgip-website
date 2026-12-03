import SwiftUI

/// One credit row editor — a plain-text prefix ("Logo by:"), a linked name
/// ("Person A"), and the link it points at. Mirrors `WhmsycodeFeatureRowEditor`
/// / `LegalSectionRowEditor` so the Credits list in WhmsycodeAppEditorView
/// reads the same as the other repeating-row editors. An empty link renders
/// the name as plain text on the live site (see renderApp's renderCredits).
struct WhmsycodeCreditRowEditor: View {
    @Binding var credit: WhmsycodeCredit
    var onDelete: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .bottom) {
                LabeledField(label: "Prefix (e.g. \u{201C}Logo by:\u{201D})", text: $credit.prefix)
                LabeledField(label: "Name (the link text)", text: $credit.name)
                Button {
                    onDelete()
                } label: {
                    Image(systemName: "trash")
                }
                .buttonStyle(.badgipIcon(tint: .red))
            }
            LabeledField(label: "Link (https://\u{2026} — optional)", text: $credit.href)
            Divider()
        }
    }
}
