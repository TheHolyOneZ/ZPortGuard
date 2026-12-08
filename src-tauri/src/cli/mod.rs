use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(
    name = "zportguard",
    about = "Watch dev ports and see or stop what holds them"
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Commands,
}

#[derive(Subcommand)]
pub enum Commands {
    #[command(about = "List every listening TCP port and bound UDP port with its process")]
    Status,
    #[command(about = "Stop the process holding a port, with the same safety checks as the app")]
    Kill {
        #[arg(help = "Port number, for example 3000")]
        port: u16,
    },
    #[command(about = "Add a port to the watched list and to the active profile")]
    Watch {
        #[arg(help = "Port number, for example 3000")]
        port: u16,
    },
}

pub fn run_cli() -> i32 {
    let cli = Cli::parse();
    match cli.command {
        Commands::Status => status::run(),
        Commands::Kill { port } => kill::run(port),
        Commands::Watch { port } => watch::run(port),
    }
}

mod kill;
mod status;
mod watch;
