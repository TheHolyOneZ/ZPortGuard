use crate::config;

pub fn run(port: u16) -> i32 {
    if port == 0 {
        eprintln!("Port 0 cannot be watched.");
        return 1;
    }
    match config::add_port_to_config(port) {
        Ok(profile) => {
            println!("Watching port {port} in profile {profile}. A running ZPortGuard picks it up on its next scan.");
            0
        }
        Err(e) => {
            eprintln!("Could not add port {port}: {e}");
            1
        }
    }
}
