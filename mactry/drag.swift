import CoreGraphics
import Foundation
// drag x y waitMs totalDx : the pointer goes there, presses, waits, moves right in steps and lets go. Prints where the cursor is at the end.
let a = CommandLine.arguments.dropFirst().map { Double($0)! }
let src = CGEventSource(stateID: .hidSystemState)
let screen = CGDisplayBounds(CGMainDisplayID())
func post(_ t: CGEventType, _ p: CGPoint, _ dx: Int64 = 0) {
  let e = CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: p, mouseButton: .left)!
  e.setIntegerValueField(.mouseEventDeltaX, value: dx); e.setIntegerValueField(.mouseEventClickState, value: 1)
  e.post(tap: .cghidEventTap); usleep(16000)
}
let start = CGPoint(x: a[0], y: a[1])
post(.mouseMoved, start); usleep(200000)
post(.leftMouseDown, start); usleep(UInt32(a[2] * 1000))
var x = start.x; var left = a[3]
// what a real mouse does: the cursor stops at the screen's edge and brings no more movement; held by the page it stays and the movement goes on
while left > 0 {
  let was = CGEvent(source: nil)!.location.x
  let nx = min(x + 10, screen.maxX - 1)
  post(.leftMouseDragged, CGPoint(x: nx, y: start.y), Int64(nx - x > 0 ? 10 : 0)); left -= 10
  let now = CGEvent(source: nil)!.location.x
  x = now == was && nx != was ? was : nx // held: it did not follow
}
let end = CGEvent(source: nil)!.location
post(.leftMouseUp, end); usleep(200000)
print("screen \(screen.width) start \(start.x) cursor before release \(end.x)")
