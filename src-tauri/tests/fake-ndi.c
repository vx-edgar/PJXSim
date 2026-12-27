// A stand-in for the NDI library, for the test in src/ndi.rs: one source, "TEST (Bars)", a 6 x 4 RGBX picture 50 times a second.
// Our own code after the public interface; nothing of NDI is in here.
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
typedef struct { const char *name, *url; } source;
typedef struct { int xres, yres, fourcc, rate_n, rate_d; float aspect; int format; int64_t timecode; uint8_t *data; int stride; const char *metadata; int64_t timestamp; } video;
static const source ONE = { "TEST (Bars)", "127.0.0.1:5961" };
int fake_receivers = 0, fake_frames_out = 0;
const char *NDIlib_version(void) { return "NDI SDK LINUX 00:00:00 Jan  1 2026 6.2.0.0"; }
bool NDIlib_initialize(void) { return true; }
bool NDIlib_is_supported_CPU(void) { return true; }
void *NDIlib_find_create_v2(const void *s) { return malloc(1); }
const source *NDIlib_find_get_current_sources(void *f, uint32_t *n) { *n = 1; return &ONE; }
bool NDIlib_find_wait_for_sources(void *f, uint32_t ms) { usleep(ms * 1000); return false; }
void *NDIlib_recv_create_v3(const void *s) { fake_receivers++; return malloc(1); }
void NDIlib_recv_destroy(void *r) { fake_receivers--; free(r); }
int NDIlib_recv_get_no_connections(void *r) { return 1; }
int NDIlib_recv_capture_v3(void *r, video *v, void *a, void *m, uint32_t ms) {
  static uint8_t n = 0;
  usleep(20000);
  if (!v) return 0;
  memset(v, 0, sizeof *v);
  v->xres = 6; v->yres = 4; v->fourcc = 'R' | 'G' << 8 | 'B' << 16 | 'X' << 24; v->rate_n = 50; v->rate_d = 1; v->aspect = 1.5f; v->format = 1; v->stride = 32;
  v->data = calloc(4, 32); n++;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 6; x++) { uint8_t *p = v->data + y * 32 + x * 4; p[0] = n; p[1] = x; p[2] = y; }
  fake_frames_out++;
  return 1;
}
void NDIlib_recv_free_video_v2(void *r, const video *v) { fake_frames_out--; free(v->data); }
// the rest of what a library must have; never called here
#define NONE(name) long name() { return 0; }
NONE(NDIlib_destroy)
NONE(NDIlib_find_destroy)
NONE(NDIlib_recv_connect)
NONE(NDIlib_recv_free_audio_v3)
NONE(NDIlib_recv_free_metadata)
NONE(NDIlib_recv_send_metadata)
NONE(NDIlib_recv_set_tally)
NONE(NDIlib_recv_get_performance)
NONE(NDIlib_recv_get_queue)
NONE(NDIlib_recv_ptz_is_supported)
NONE(NDIlib_recv_ptz_zoom)
NONE(NDIlib_recv_ptz_zoom_speed)
NONE(NDIlib_recv_ptz_pan_tilt)
NONE(NDIlib_recv_ptz_pan_tilt_speed)
NONE(NDIlib_recv_ptz_store_preset)
NONE(NDIlib_recv_ptz_recall_preset)
NONE(NDIlib_recv_ptz_auto_focus)
NONE(NDIlib_recv_ptz_focus)
NONE(NDIlib_recv_ptz_focus_speed)
NONE(NDIlib_recv_ptz_white_balance_auto)
NONE(NDIlib_recv_ptz_white_balance_indoor)
NONE(NDIlib_recv_ptz_white_balance_outdoor)
NONE(NDIlib_recv_ptz_white_balance_oneshot)
NONE(NDIlib_recv_ptz_white_balance_manual)
NONE(NDIlib_recv_ptz_exposure_auto)
NONE(NDIlib_recv_ptz_exposure_manual)
NONE(NDIlib_recv_ptz_exposure_manual_v2)
NONE(NDIlib_send_create)
NONE(NDIlib_send_destroy)
NONE(NDIlib_send_send_video_v2)
NONE(NDIlib_send_send_video_async_v2)
NONE(NDIlib_send_send_audio_v3)
NONE(NDIlib_send_send_metadata)
NONE(NDIlib_send_get_tally)
NONE(NDIlib_send_get_no_connections)
NONE(NDIlib_send_clear_connection_metadata)
NONE(NDIlib_send_add_connection_metadata)
NONE(NDIlib_send_set_failover)
NONE(NDIlib_send_get_source_name)
NONE(NDIlib_framesync_create)
NONE(NDIlib_framesync_destroy)
NONE(NDIlib_framesync_capture_audio_v2)
NONE(NDIlib_framesync_free_audio_v2)
NONE(NDIlib_framesync_audio_queue_depth)
NONE(NDIlib_framesync_capture_video)
NONE(NDIlib_framesync_free_video)
