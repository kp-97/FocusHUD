fn main() {
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build();

    // `tauri-build` links `resource.lib` (which contains the Common Controls v6
    // manifest required by `comctl32.dll!TaskDialogIndirect`) only into `[[bin]]`
    // targets via `rustc-link-arg-bins`. Unit test executables built from `[lib]`
    // do not receive `resource.lib` and fail at startup with
    // `0xc0000139 (STATUS_ENTRYPOINT_NOT_FOUND)` when any test pulls in `tauri`.
    // Embed the Common Controls v6 manifest dependency for MSVC targets while
    // disabling linker-generated manifests on `[[bin]]` targets so they don't
    // conflict with `tauri-build`'s `resource.lib`.
    if std::env::var_os("CARGO_CFG_WINDOWS").is_some()
        && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc")
    {
        println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
        println!(
            "cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'"
        );
        println!("cargo:rustc-link-arg-bins=/MANIFEST:NO");
    }
}
