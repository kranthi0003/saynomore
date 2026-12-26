import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let logo = NSImage(contentsOfFile: "packages/web/public/favicon.svg")!
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
                                      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                      colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let edge = CGFloat(pixels)
        let bounds = NSRect(x: 0, y: 0, width: edge, height: edge)
        let shape = NSBezierPath(roundedRect: bounds.insetBy(dx: edge * 0.06, dy: edge * 0.06),
                                 xRadius: edge * 0.2, yRadius: edge * 0.2)
        NSGradient(starting: NSColor(srgbRed: 0.33, green: 0.25, blue: 0.44, alpha: 1),
                   ending: NSColor(srgbRed: 0.11, green: 0.09, blue: 0.17, alpha: 1))!.draw(in: shape, angle: -90)
        logo.draw(in: bounds.insetBy(dx: edge * 0.18, dy: edge * 0.18))
        NSGraphicsContext.restoreGraphicsState()
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(size)x\(size)\(suffix).png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
