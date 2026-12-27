#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod assets;
mod config;
mod input_hook;
mod platform;

use config::{COATS, MODES, Settings};
use input_hook::HookEvent;
use platform::RectPx;
use serde_json::{json, Value};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::{Duration, Instant};

use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::window::{Window, WindowBuilder, WindowId};

#[cfg(target_os = "windows")]
use tao::platform::windows::WindowBuilderExtWindows;

use tray_icon::menu::{Menu, MenuEvent, MenuId, MenuItem, PredefinedMenuItem};
use tray_icon::{Icon, MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use wry::http::{Response, StatusCode};
use wry::{WebContext, WebView, WebViewBuilder};

#[derive(Debug, Clone)]
enum UserEvent {
    Hook(HookEvent),
    PetIpc(String),
    PanelIpc(String),
    TrayClick,
    MenuAction(MenuId),
}

fn log_line(log_path: &PathBuf, msg: &str) {
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log_path) {
        let _ = writeln!(f, "{}", msg);
    }
}

fn load_tray_icon(coat: &str) -> Icon {
    let bytes = assets::get_tray_icon_png(coat);
    if let Some((rgba, w, h)) = assets::decode_png_rgba(bytes) {
        if let Ok(ic) = Icon::from_rgba(rgba, w, h) {
            return ic;
        }
    }
    Icon::from_rgba([234u8, 183, 60, 255].repeat(16 * 16), 16, 16).unwrap()
}

struct MenuIds {
    open_panel: MenuId,
    toss_yarn: MenuId,
    next_coat: MenuId,
    next_mode: MenuId,
    toggle_vis: MenuId,
    spawn_extra: MenuId,
    quit: MenuId,
}

fn build_tray_menu(settings: &Settings) -> (Menu, MenuIds) {
    let t = |key: &str| settings.text(key);
    let status = if settings.visible { t(&settings.mode) } else { t("hidden") };
    let mod_key = if settings.hotkey_modifier == "ctrl_alt" { "Ctrl+Alt+9" } else { "Ctrl+9" };
    let vis_label = format!("{} ({})", t(if settings.visible { "hide" } else { "show" }), mod_key);

    let m_status = MenuItem::new(status, false, None);
    let m_panel = MenuItem::new(t("panel"), true, None);
    let m_yarn = MenuItem::new(t("act5"), true, None);
    let m_coat = MenuItem::new(t("act6"), true, None);
    let m_mode = MenuItem::new(t("act7"), true, None);
    let m_vis = MenuItem::new(&vis_label, true, None);
    let m_extra = MenuItem::new(t("extra"), true, None);
    let m_quit = MenuItem::new(t("quit"), true, None);

    let ids = MenuIds {
        open_panel: m_panel.id().clone(),
        toss_yarn: m_yarn.id().clone(),
        next_coat: m_coat.id().clone(),
        next_mode: m_mode.id().clone(),
        toggle_vis: m_vis.id().clone(),
        spawn_extra: m_extra.id().clone(),
        quit: m_quit.id().clone(),
    };

    let menu = Menu::new();
    let _ = menu.append(&m_status);
    let _ = menu.append(&PredefinedMenuItem::separator());
    let _ = menu.append(&m_panel);
    let _ = menu.append(&m_yarn);
    let _ = menu.append(&m_coat);
    let _ = menu.append(&m_mode);
    let _ = menu.append(&PredefinedMenuItem::separator());
    let _ = menu.append(&m_vis);
    let _ = menu.append(&m_extra);
    let _ = menu.append(&PredefinedMenuItem::separator());
    let _ = menu.append(&m_quit);

    (menu, ids)
}

fn urlencoding_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Some(v) = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn create_protocol_handler(
) -> impl Fn(wry::WebViewId<'_>, wry::http::Request<Vec<u8>>) -> Response<std::borrow::Cow<'static, [u8]>>
{
    |_id, req| {
        let path = req.uri().path();
        // VRM pet models live next to the exe: <data dir>/vrm/*.vrm (user-provided, never embedded).
        if let Some(name) = path.strip_prefix("/vrm/") {
            let decoded = urlencoding_decode(name);
            let ok = decoded.to_lowercase().ends_with(".vrm") && !decoded.contains('/') && !decoded.contains('\\') && !decoded.contains("..");
            if ok {
                let file = config::resolve_data_dir().join("vrm").join(&decoded);
                if let Ok(bytes) = std::fs::read(&file) {
                    return Response::builder()
                        .status(StatusCode::OK)
                        .header("Content-Type", "application/octet-stream")
                        .header("Access-Control-Allow-Origin", "*")
                        .body(std::borrow::Cow::Owned(bytes))
                        .unwrap();
                }
            }
            return Response::builder()
                .status(StatusCode::NOT_FOUND)
                .body(std::borrow::Cow::Borrowed(&b"VRM not found"[..]))
                .unwrap();
        }
        if let Some(asset) = assets::get_web_asset(path) {
            Response::builder()
                .status(StatusCode::OK)
                .header("Content-Type", asset.mime)
                .header("Access-Control-Allow-Origin", "*")
                .body(asset.data)
                .unwrap()
        } else {
            Response::builder()
                .status(StatusCode::NOT_FOUND)
                .body(std::borrow::Cow::Borrowed(&b"Not Found"[..]))
                .unwrap()
        }
    }
}

fn eval_fast(wv: &WebView, s: &str) {
    if let Ok(js_str) = serde_json::to_string(s) {
        let _ = wv.evaluate_script(&format!("window.__petFast&&window.__petFast({})", js_str));
    }
}

// Keep overlay and individual work areas in the same native coordinate space.
fn send_layout(wv: &WebView, actual: RectPx) {
    let mut msg = format!("b:{},{},{},{}", actual.x, actual.y, actual.w, actual.h);
    for m in platform::get_monitors_sorted() {
        let r = m.work;
        msg.push_str(&format!(",{},{},{},{}", r.x, r.y, r.w, r.h));
    }
    eval_fast(wv, &msg);
}

fn eval_config(wv: &WebView, settings: &Settings, toast: Option<&str>, silent: bool) {
    let mut cfg_val = serde_json::to_value(settings).unwrap_or(json!({}));
    if let (Some(obj), Some(t)) = (cfg_val.as_object_mut(), toast) {
        obj.insert("toast".to_string(), Value::String(t.to_string()));
    }
    cfg_val["strings"] = settings.strings().clone();
    let payload = json!({ "silent": silent, "config": cfg_val });
    if let Ok(s) = serde_json::to_string(&payload) {
        let _ = wv.evaluate_script(&format!("window.__petConfig&&window.__petConfig({})", s));
    }
}

fn eval_action(wv: &WebView, action: &str, payload: Option<Value>) {
    let obj = json!({ "action": action, "payload": payload });
    if let Ok(s) = serde_json::to_string(&obj) {
        let _ = wv.evaluate_script(&format!("window.__petAction&&window.__petAction({})", s));
    }
}

fn push_panel_state(wv: &WebView, settings: &Settings) {
    let st = json!({
        "settings": settings,
        "strings": settings.strings(),
        "monitors": platform::monitor_list_json(settings),
        "autoStart": config::get_autostart_enabled(),
        "vrmModels": config::list_vrm_models(),
    });
    if let Ok(s) = serde_json::to_string(&st) {
        let _ = wv.evaluate_script(&format!("window.__panelState&&window.__panelState({})", s));
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let allow_multi = args.iter().any(|a| a == "--multi");
    let show_panel_on_start = args.iter().any(|a| a == "--show-panel")
        || (!allow_multi && !args.iter().any(|a| a == "--hidden"));

    if !platform::acquire_single_instance(allow_multi) {
        return;
    }

    platform::init_app_env();

    let data_dir = config::resolve_data_dir();
    let log_path = data_dir.join("runtime_rust.log");
    let _ = std::fs::write(&log_path, "");

    let mut settings = config::load_settings(&data_dir);
    if allow_multi {
        settings.coat = if settings.coat == "kitsune" {
            "mochi".to_string()
        } else {
            "kitsune".to_string()
        };
        settings.mode = "roam".to_string();
    }

    let mut current_bounds = platform::compute_target_bounds(settings.monitor_index);
    log_line(
        &log_path,
        &format!(
            "CatCursorPet Rust starting... monitorIndex={} bounds={:?}",
            settings.monitor_index, current_bounds
        ),
    );

    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy: EventLoopProxy<UserEvent> = event_loop.create_proxy();

    {
        let p = proxy.clone();
        TrayIconEvent::set_event_handler(Some(move |ev: TrayIconEvent| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = ev
            {
                let _ = p.send_event(UserEvent::TrayClick);
            }
        }));
    }
    {
        let p = proxy.clone();
        MenuEvent::set_event_handler(Some(move |ev: MenuEvent| {
            let _ = p.send_event(UserEvent::MenuAction(ev.id));
        }));
    }

    // 1. Transparent click-through overlay window
    let mut ov_builder = WindowBuilder::new()
        .with_title("Cat Cursor Pet")
        .with_transparent(true)
        .with_decorations(false)
        .with_always_on_top(true)
        .with_resizable(false)
        .with_visible(false);
    #[cfg(target_os = "windows")]
    {
        ov_builder = ov_builder.with_skip_taskbar(true);
    }
    let overlay_win = ov_builder
        .build(&event_loop)
        .expect("Failed to create overlay window");

    platform::set_window_rect(&overlay_win, current_bounds);
    let _ = overlay_win.set_ignore_cursor_events(true);
    platform::apply_overlay_styles(&overlay_win);
    let overlay_win_id: WindowId = overlay_win.id();
    let mut target_bounds: RectPx = current_bounds;
    // How many times we re-assert the target rect if the OS moves/shrinks the overlay (DPI hops).
    let mut reapply_budget: u8 = 3;
    // Re-raising a full-screen layered TOPMOST window forces DWM to recomposite the whole desktop;
    // doing it on every mouse move while dragging (60+/s) caused heavy stutter. Throttle it.
    let mut last_raise = Instant::now() - std::time::Duration::from_secs(5);

    // 2. QuickPanel popover window
    let mut pn_builder = WindowBuilder::new()
        .with_title(settings.text("panel"))
        .with_transparent(true)
        .with_decorations(false)
        .with_always_on_top(true)
        .with_resizable(false)
        .with_visible(false);
    #[cfg(target_os = "windows")]
    {
        pn_builder = pn_builder.with_skip_taskbar(true);
    }
    let panel_win = pn_builder
        .build(&event_loop)
        .expect("Failed to create QuickPanel window");

    platform::position_quick_panel(&panel_win);
    platform::configure_panel_styles(&panel_win);
    let panel_win_id: WindowId = panel_win.id();

    let wv_data = data_dir.join("webview2");
    let _ = std::fs::create_dir_all(&wv_data);
    let mut web_ctx_pet = WebContext::new(Some(wv_data.clone()));
    let mut web_ctx_panel = WebContext::new(Some(wv_data));

    log_line(&log_path, "Building overlay WebView...");
    let proxy_pet = proxy.clone();
    let overlay_url = format!("{}/index.html", platform::BASE_URL);
    let overlay_wv = WebViewBuilder::with_web_context(&mut web_ctx_pet)
        .with_transparent(true)
        .with_background_color((0, 0, 0, 0))
        .with_custom_protocol("pet".into(), create_protocol_handler())
        .with_ipc_handler(move |req| {
            let _ = proxy_pet.send_event(UserEvent::PetIpc(req.body().clone()));
        })
        .with_url(&overlay_url)
        .build(&overlay_win)
        .expect("Failed to create overlay WebView");
    log_line(&log_path, "Overlay WebView built OK. Building panel WebView...");

    let proxy_panel = proxy.clone();
    let panel_url = format!("{}/panel.html", platform::BASE_URL);
    let panel_wv = WebViewBuilder::with_web_context(&mut web_ctx_panel)
        .with_transparent(true)
        .with_background_color((0, 0, 0, 0))
        .with_custom_protocol("pet".into(), create_protocol_handler())
        .with_ipc_handler(move |req| {
            let _ = proxy_panel.send_event(UserEvent::PanelIpc(req.body().clone()));
        })
        .with_url(&panel_url)
        .build(&panel_win)
        .expect("Failed to create QuickPanel WebView");
    log_line(&log_path, "Panel WebView built OK.");

    // 3. System Tray / macOS Menu Bar Icon
    let (menu, mut menu_ids) = build_tray_menu(&settings);
    let tray: Option<TrayIcon> = TrayIconBuilder::new()
        .with_tooltip(settings.text("tip"))
        .with_icon(load_tray_icon(&settings.coat))
        .with_menu(Box::new(menu))
        .build()
        .ok();

    // 4. Native OS Input Hooks (Win32 / macOS CGEventTap)
    input_hook::set_hotkey_config(settings.hotkeys_enabled, settings.hotkey_modifier == "ctrl_alt");
    input_hook::start(proxy.clone(), UserEvent::Hook);

    let mut pet_ready = false;
    let mut dragging_left = false;
    let mut panel_opened_at = Instant::now();
    // Re-detect resolution / monitor plug / taskbar changes every few seconds (cheap EnumDisplayMonitors).
    let mut last_monitors = platform::get_monitors_sorted();
    let mut next_check = Instant::now() + Duration::from_secs(2);

    let show_quick_panel = |panel_win: &Window, panel_wv: &WebView, settings: &Settings, opened_at: &mut Instant| {
        // Keep the last position until the title bar is no longer reachable.
        let r = platform::get_window_rect(panel_win);
        if !platform::get_monitors_sorted().iter().any(|m| m.work.contains(r.x + r.w / 2, r.y + 20)) {
            platform::position_quick_panel(panel_win);
        }
        // Make the WebView exactly fill the panel window (otherwise it can overflow right/bottom and get clipped).
        let inner = panel_win.inner_size();
        let _ = panel_wv.set_bounds(wry::Rect {
            position: wry::dpi::PhysicalPosition::new(0, 0).into(),
            size: wry::dpi::PhysicalSize::new(inner.width, inner.height).into(),
        });
        panel_win.set_visible(true);
        input_hook::set_panel_rect(Some(platform::get_window_rect(panel_win)));
        panel_win.set_focus();
        push_panel_state(panel_wv, settings);
        *opened_at = Instant::now();
    };

    let hide_quick_panel = |panel_win: &Window| {
        panel_win.set_visible(false);
        input_hook::set_panel_rect(None);
    };

    let apply_bounds = |overlay_win: &Window, overlay_wv: &WebView, settings: &Settings, target_bounds: &mut RectPx, current_bounds: &mut RectPx, pet_ready: bool, log_path: &PathBuf| {
        let target = platform::compute_target_bounds(settings.monitor_index);
        platform::set_window_rect(overlay_win, target);
        let _ = overlay_win.set_ignore_cursor_events(true);
        platform::apply_overlay_styles(overlay_win);
        *target_bounds = target;
        // Never trust the requested rect: mixed DPI (Windows) or AppKit clamping (macOS) may change it.
        let actual = platform::get_window_rect(overlay_win);
        *current_bounds = actual;
        if pet_ready {
            send_layout(overlay_wv, actual);
        }
        log_line(log_path, &format!("Applied overlay bounds: target={:?} actual={:?}", target, actual));
    };

    event_loop.run(move |event, _, control_flow| {
        if Instant::now() >= next_check {
            next_check = Instant::now() + Duration::from_secs(2);
            let monitors = platform::get_monitors_sorted();
            // Moving a taskbar or rearranging displays can leave the outer rectangle unchanged.
            if pet_ready && monitors != last_monitors {
                last_monitors = monitors;
                reapply_budget = 3;
                apply_bounds(&overlay_win, &overlay_wv, &settings, &mut target_bounds, &mut current_bounds, true, &log_path);
                push_panel_state(&panel_wv, &settings);
            }
        }
        *control_flow = ControlFlow::WaitUntil(next_check);

        let apply_patch = |patch: &Value,
                           toast: Option<String>,
                           settings: &mut Settings,
                           tray: &Option<TrayIcon>,
                           menu_ids: &mut MenuIds,
                           overlay_wv: &WebView,
                           panel_wv: &WebView,
                           pet_ready: bool| {
            let prev_coat = settings.coat.clone();
            settings.apply_patch(patch);
            config::save_settings(&data_dir, settings, allow_multi);

            if !settings.visible || !settings.yarn_enabled {
                input_hook::set_yarn_hitbox(0, 0, 0);
            }
            input_hook::set_hotkey_config(
                settings.hotkeys_enabled,
                settings.hotkey_modifier == "ctrl_alt",
            );

            if patch.get("language").is_some() {
                panel_win.set_title(settings.text("panel"));
            }
            if let Some(tr) = tray {
                let _ = tr.set_tooltip(Some(settings.text("tip")));
                if settings.coat != prev_coat {
                    let _ = tr.set_icon(Some(load_tray_icon(&settings.coat)));
                }
                let (new_menu, new_ids) = build_tray_menu(settings);
                tr.set_menu(Some(Box::new(new_menu)));
                *menu_ids = new_ids;
            }
            if pet_ready {
                eval_config(overlay_wv, settings, toast.as_deref(), false);
            }
            push_panel_state(panel_wv, settings);
        };

        let trigger_digit = |digit: u8,
                             settings: &mut Settings,
                             tray: &Option<TrayIcon>,
                             menu_ids: &mut MenuIds,
                             overlay_wv: &WebView,
                             panel_wv: &WebView,
                             pet_ready: bool| {
            match digit {
                1 => { if pet_ready { eval_action(overlay_wv, "meow", Some(json!({ "loud": 1 }))); } }
                2 => { if pet_ready { eval_action(overlay_wv, "purr", None); } }
                3 => { if pet_ready { eval_action(overlay_wv, "spinFall", None); } }
                4 => { if pet_ready { eval_action(overlay_wv, "stretch", None); } }
                5 => {
                    apply_patch(&json!({ "yarnEnabled": true }), None, settings, tray, menu_ids, overlay_wv, panel_wv, pet_ready);
                    if pet_ready { eval_action(overlay_wv, "tossYarn", None); }
                }
                6 => {
                    let idx = COATS.iter().position(|&c| c == settings.coat).unwrap_or(0);
                    let next = &COATS[(idx + 1) % COATS.len()];
                    apply_patch(&json!({ "coat": next }), Some(settings.text(next).to_string()), settings, tray, menu_ids, overlay_wv, panel_wv, pet_ready);
                }
                7 => {
                    let idx = MODES.iter().position(|&m| m == settings.mode).unwrap_or(0);
                    let next_mode = MODES[(idx + 1) % MODES.len()];
                    let msg = settings.text(next_mode);
                    apply_patch(&json!({ "mode": next_mode }), Some(msg.to_string()), settings, tray, menu_ids, overlay_wv, panel_wv, pet_ready);
                }
                8 => { if pet_ready { eval_action(overlay_wv, "loading", None); } }
                9 => {
                    let next_vis = !settings.visible;
                    let msg = if next_vis { Some(settings.text("back").to_string()) } else { None };
                    apply_patch(&json!({ "visible": next_vis }), msg, settings, tray, menu_ids, overlay_wv, panel_wv, pet_ready);
                }
                _ => {}
            }
        };

        match event {
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Focused(false),
                ..
            } if window_id == panel_win_id => {
                if panel_opened_at.elapsed().as_millis() > 400 {
                    hide_quick_panel(&panel_win);
                }
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Moved(_),
                ..
            } if window_id == panel_win_id && panel_win.is_visible() => {
                input_hook::set_panel_rect(Some(platform::get_window_rect(&panel_win)));
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Resized(size),
                ..
            } if window_id == panel_win_id && panel_win.is_visible() => {
                input_hook::set_panel_rect(Some(platform::get_window_rect(&panel_win)));
                let _ = panel_wv.set_bounds(wry::Rect {
                    position: wry::dpi::PhysicalPosition::new(0, 0).into(),
                    size: wry::dpi::PhysicalSize::new(size.width, size.height).into(),
                });
            }
            // Windows mixed-DPI: when the overlay crosses monitors, WM_DPICHANGED would SHRINK it to the
            // "suggested" size — that squeezed the whole playground into one corner. Keep our exact size.
            #[cfg(target_os = "windows")]
            Event::WindowEvent {
                window_id,
                event: WindowEvent::ScaleFactorChanged { new_inner_size, .. },
                ..
            } if window_id == overlay_win_id => {
                *new_inner_size = tao::dpi::PhysicalSize::new(target_bounds.w.max(1) as u32, target_bounds.h.max(1) as u32);
                log_line(&log_path, &format!("Overlay DPI changed -> forcing size {}x{}", target_bounds.w, target_bounds.h));
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Moved(_) | WindowEvent::Resized(_),
                ..
            } if window_id == overlay_win_id => {
                let actual = platform::get_window_rect(&overlay_win);
                let changed = actual.x != current_bounds.x
                    || actual.y != current_bounds.y
                    || actual.w != current_bounds.w
                    || actual.h != current_bounds.h;
                if changed {
                    current_bounds = actual;
                    if pet_ready {
                        send_layout(&overlay_wv, actual);
                    }
                    let off_target = (actual.x - target_bounds.x).abs() > 2
                        || (actual.y - target_bounds.y).abs() > 2
                        || (actual.w - target_bounds.w).abs() > 2
                        || (actual.h - target_bounds.h).abs() > 2;
                    if off_target && reapply_budget > 0 {
                        reapply_budget -= 1;
                        platform::set_window_rect(&overlay_win, target_bounds);
                    }
                    log_line(&log_path, &format!("Overlay moved/resized by OS: actual={:?} target={:?}", actual, target_bounds));
                }
            }
            Event::UserEvent(UserEvent::Hook(ev)) => match ev {
                HookEvent::MouseMove(x, y) => {
                    // macOS: one NSWindow can't span displays, so hop the playground to whichever
                    // display the cursor enters (only in "All monitors" mode).
                    #[cfg(target_os = "macos")]
                    {
                        if pet_ready && settings.monitor_index == 0 && !target_bounds.contains(x, y) {
                            reapply_budget = 3;
                            apply_bounds(&overlay_win, &overlay_wv, &settings, &mut target_bounds, &mut current_bounds, pet_ready, &log_path);
                        }
                    }
                    if pet_ready {
                        if dragging_left && last_raise.elapsed().as_millis() >= 300 {
                            last_raise = Instant::now();
                            platform::ensure_overlay_highest(&overlay_win, &panel_win);
                        }
                        eval_fast(&overlay_wv, &format!("m:{},{}", x, y));
                    }
                }
                HookEvent::MouseDown { btn, x, y, flag } => {
                    if btn == 0 {
                        dragging_left = true;
                        platform::set_overlay_drag_level(&overlay_win, true);
                    }
                    if pet_ready {
                        // Send the press to the page FIRST so the kick/grab reacts instantly.
                        eval_fast(&overlay_wv, &format!("d:{},{},{},{}", btn, x, y, flag));
                        if last_raise.elapsed().as_millis() >= 120 {
                            last_raise = Instant::now();
                            platform::ensure_overlay_highest(&overlay_win, &panel_win);
                        }
                    }
                }
                HookEvent::MouseUp { btn, x, y } => {
                    if btn == 0 {
                        dragging_left = false;
                        platform::set_overlay_drag_level(&overlay_win, false);
                    }
                    if pet_ready {
                        eval_fast(&overlay_wv, &format!("u:{},{},{}", btn, x, y));
                        if last_raise.elapsed().as_millis() >= 120 {
                            last_raise = Instant::now();
                            platform::ensure_overlay_highest(&overlay_win, &panel_win);
                        }
                    }
                }
                HookEvent::Wheel(dx, dy) => {
                    if pet_ready {
                        if last_raise.elapsed().as_millis() >= 300 {
                            last_raise = Instant::now();
                            platform::ensure_overlay_highest(&overlay_win, &panel_win);
                        }
                        eval_fast(&overlay_wv, &format!("w:{},{}", dx, dy));
                    }
                }
                HookEvent::Volume(loud) => {
                    if pet_ready {
                        eval_fast(&overlay_wv, &format!("v:{}", loud));
                    }
                }
                HookEvent::Hotkey(0) => {
                    log_line(&log_path, "Emergency quit hotkey (Ctrl+Alt+Shift+Q) pressed. Bye!");
                    input_hook::stop();
                    *control_flow = ControlFlow::Exit;
                }
                HookEvent::Hotkey(digit) => {
                    trigger_digit(digit, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                }
            },
            Event::UserEvent(UserEvent::PetIpc(body)) => {
                if let Ok(v) = serde_json::from_str::<Value>(&body) {
                    match v.get("t").and_then(|x| x.as_str()) {
                        Some("ready") => {
                            pet_ready = true;
                            overlay_win.set_visible(true);
                            reapply_budget = 3;
                            apply_bounds(&overlay_win, &overlay_wv, &settings, &mut target_bounds, &mut current_bounds, true, &log_path);
                            let mod_txt = if settings.hotkey_modifier == "ctrl_alt" { "Ctrl+Alt" } else { "Ctrl" };
                            let toast = format!("{} {}+1–9 {}", settings.text("act1"), mod_txt, settings.text("welcome"));
                            eval_config(&overlay_wv, &settings, Some(&toast), false);
                            if let Some((cx, cy)) = platform::get_cursor_pos() {
                                eval_fast(&overlay_wv, &format!("m:{},{}", cx, cy));
                            }
                            if show_panel_on_start {
                                show_quick_panel(&panel_win, &panel_wv, &settings, &mut panel_opened_at);
                            }
                            log_line(&log_path, "PET READY! Overlay shown & click-through.");
                        }
                        Some("log") => {
                            let msg = v.get("msg").and_then(|x| x.as_str()).unwrap_or("");
                            log_line(&log_path, &format!("[js] {}", msg.chars().take(400).collect::<String>()));
                        }
                        Some("yarn") => {
                            let r = v.get("r").and_then(|x| x.as_f64()).unwrap_or(0.0);
                            if !settings.visible || !settings.yarn_enabled || r <= 0.0 {
                                input_hook::set_yarn_hitbox(0, 0, 0);
                            } else {
                                let lx = v.get("x").and_then(|x| x.as_f64()).unwrap_or(0.0);
                                let ly = v.get("y").and_then(|x| x.as_f64()).unwrap_or(0.0);
                                let cw = v.get("cw").and_then(|x| x.as_f64()).unwrap_or(1.0).max(1.0);
                                let ch = v.get("ch").and_then(|x| x.as_f64()).unwrap_or(1.0).max(1.0);
                                let sx = (current_bounds.w as f64) / cw;
                                let sy = (current_bounds.h as f64) / ch;
                                let px = current_bounds.x + (lx * sx).round() as i32;
                                let py = current_bounds.y + (ly * sy).round() as i32;
                                let pr = (r * sx.max(sy)).round().max(12.0) as i32;
                                input_hook::set_yarn_hitbox(px, py, pr);
                            }
                        }
                        _ => {}
                    }
                }
            }
            Event::UserEvent(UserEvent::PanelIpc(body)) => {
                if let Ok(v) = serde_json::from_str::<Value>(&body) {
                    match v.get("t").and_then(|x| x.as_str()) {
                        Some("getState") => push_panel_state(&panel_wv, &settings),
                        Some("metrics") => {
                            let r = platform::get_window_rect(&panel_win);
                            log_line(&log_path, &format!("Panel metrics: css={}x{} dpr={} window={:?}",
                                v.get("w").and_then(|x| x.as_f64()).unwrap_or(0.0),
                                v.get("h").and_then(|x| x.as_f64()).unwrap_or(0.0),
                                v.get("dpr").and_then(|x| x.as_f64()).unwrap_or(0.0), r));
                        }
                        Some("digit") => {
                            if let Some(d) = v.get("digit").and_then(|x| x.as_u64()) {
                                trigger_digit(d as u8, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                            }
                        }
                        Some("update") => {
                            if let Some(patch) = v.get("patch") {
                                let toast = if let Some(key) = patch.get("coat").or_else(|| patch.get("mode")).and_then(Value::as_str) {
                                    Some(settings.text(key).to_string())
                                } else {
                                    patch.get("scale").and_then(Value::as_f64).map(|sc| {
                                        format!("{} {}%", settings.text("size"), (sc * 100.0).round())
                                    })
                                };
                                apply_patch(patch, toast, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                            }
                        }
                        Some("monitor") => {
                            if let Some(idx) = v.get("index").and_then(|x| x.as_u64()) {
                                settings.monitor_index = idx as usize;
                                config::save_settings(&data_dir, &settings, allow_multi);
                                reapply_budget = 3;
                                apply_bounds(&overlay_win, &overlay_wv, &settings, &mut target_bounds, &mut current_bounds, pet_ready, &log_path);
                                let msg = if idx == 0 {
                                    settings.text("all").to_string()
                                } else {
                                    format!("{} {}", settings.text("monitor"), idx)
                                };
                                if pet_ready { eval_config(&overlay_wv, &settings, Some(&msg), false); }
                                push_panel_state(&panel_wv, &settings);
                            }
                        }
                        Some("autostart") => {
                            if let Some(en) = v.get("enabled").and_then(|x| x.as_bool()) {
                                config::set_autostart_enabled(en);
                                if pet_ready {
                                    eval_action(&overlay_wv, "toast", Some(json!({
                                        "text": settings.text(if en { "autoOn" } else { "autoOff" })
                                    })));
                                }
                                push_panel_state(&panel_wv, &settings);
                            }
                        }
                        Some("drag") => platform::drag_panel(&panel_win),
                        Some("hide") => hide_quick_panel(&panel_win),
                        Some("extra") => {
                            if let Ok(exe) = std::env::current_exe() {
                                let _ = Command::new(exe).arg("--multi").spawn();
                            }
                        }
                        Some("quit") => {
                            input_hook::stop();
                            *control_flow = ControlFlow::Exit;
                        }
                        _ => {}
                    }
                }
            }
            Event::UserEvent(UserEvent::TrayClick) => {
                if panel_win.is_visible() {
                    hide_quick_panel(&panel_win);
                } else {
                    show_quick_panel(&panel_win, &panel_wv, &settings, &mut panel_opened_at);
                }
            }
            Event::UserEvent(UserEvent::MenuAction(id)) => {
                if id == menu_ids.open_panel {
                    show_quick_panel(&panel_win, &panel_wv, &settings, &mut panel_opened_at);
                } else if id == menu_ids.toss_yarn {
                    trigger_digit(5, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                } else if id == menu_ids.next_coat {
                    trigger_digit(6, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                } else if id == menu_ids.next_mode {
                    trigger_digit(7, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                } else if id == menu_ids.toggle_vis {
                    trigger_digit(9, &mut settings, &tray, &mut menu_ids, &overlay_wv, &panel_wv, pet_ready);
                } else if id == menu_ids.spawn_extra {
                    if let Ok(exe) = std::env::current_exe() {
                        let _ = Command::new(exe).arg("--multi").spawn();
                    }
                } else if id == menu_ids.quit {
                    input_hook::stop();
                    *control_flow = ControlFlow::Exit;
                }
            }
            _ => {}
        }
    });
}
