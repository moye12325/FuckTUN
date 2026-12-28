//! Offline, proxy-only first-hop check. No I/O or configuration reads.
//! The two tasks denote the entire fixed HTTPS URLs in bench::target,
//! NOT arbitrary URLs on those hosts. The caller must enforce this.
//! A Key is minted before launch for one request, never reused or inferred
//! from trace text. Do not use a cancellation ticket as a request ID.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum PublicGit {
    GithubCli,
    GitlabRunner,
}
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Key {
    pub request: u128,
    pub target: PublicGit,
    pub proxy_port: u16,
    pub start_ms: u64,
}
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum State {
    SingleActiveSuccess,
    NotActive,
    Interrupted,
    MultipleOrUnknown,
}
#[derive(Clone, Copy)]
pub struct Run {
    pub key: Key,
    pub end_ms: u64,
    pub now_ms: u64,
    pub state: State,
}
pub struct Capture<'a> {
    pub key: Key,
    pub complete: bool,
    pub bytes: &'a [u8],
}
#[derive(Debug, PartialEq, Eq)]
pub enum Hop {
    Unknown,
    LocalProxyTunnel,
}
impl Run {
    // Synthetic policy. All three ticks come from the same monotonic clock.
    // Match the bench timeout; allow at most 1 s to seal and evaluate a run.
    pub fn eligible(self) -> bool {
        self.state == State::SingleActiveSuccess
            && self.key.request != 0
            && self.key.proxy_port != 0
            && matches!(
                self.end_ms.checked_sub(self.key.start_ms),
                Some(1..=119_999)
            )
            && matches!(self.now_ms.checked_sub(self.end_ms), Some(0..=1_000))
    }
}

// A narrow synthetic Git-style envelope. Strip only a fully validated prefix;
// searching for an Info substring inside a server-supplied header is unsafe.
fn payload<'a>(line: &'a str, previous: &mut Option<&'a str>) -> Option<&'a str> {
    let (stamp, rest) = line.split_once(' ')?;
    if stamp.len() != 15
        || !stamp.bytes().enumerate().all(|(i, b)| match i {
            2 | 5 => b == b':',
            8 => b == b'.',
            _ => b.is_ascii_digit(),
        })
    {
        return None;
    }
    // Fixed-width ASCII only. Reject clock reversals (including midnight).
    if &stamp[..2] > "23"
        || &stamp[3..5] > "59"
        || &stamp[6..8] > "59"
        || previous.is_some_and(|p| stamp < p)
    {
        return None;
    }
    let (number, record) = rest.strip_prefix("http.c:")?.split_once(' ')?;
    if number.is_empty()
        || number.len() > 6
        || number.starts_with('0')
        || !number.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    *previous = Some(stamp);
    Some(record.trim_start_matches(' '))
}

/// Consume the entire synthetic record stream, never a selection of matches.
/// Only the capturing worker can attest to isolation, ownership and completeness.
/// No variant of Hop expresses Clash identity, egress or remote delivery.
#[must_use]
pub fn first_hop(run: Run, trace: Capture<'_>) -> Hop {
    if !run.eligible()
        || trace.key != run.key
        || !trace.complete
        || trace.bytes.len() > 512
        || !trace.bytes.ends_with(b"\n")
    {
        return Hop::Unknown;
    }
    let Ok(text) = std::str::from_utf8(trace.bytes) else {
        return Hop::Unknown;
    };
    let host = match run.key.target {
        PublicGit::GithubCli => "github.com",
        PublicGit::GitlabRunner => "gitlab.com",
    };
    let port = run.key.proxy_port;
    let trying = format!("== Info:   Trying 127.0.0.1:{port}...");
    let connected = format!("== Info: Connected to 127.0.0.1 (127.0.0.1) port {port}");
    let tunnel = format!("=> Send header: CONNECT {host}:443 HTTP/1.1");
    let expected = [
        trying.as_str(),
        connected.as_str(),
        tunnel.as_str(),
        "<= Recv header: HTTP/1.1 200 Connection established",
    ];
    let wrapped = trace.bytes[0].is_ascii_digit(); // nonempty: checked trailing LF
    let mut previous = None;
    let mut lines = text.lines();
    for (i, want) in expected.into_iter().enumerate() {
        let Some(line) = lines.next() else {
            return Hop::Unknown;
        };
        let record = if wrapped {
            let Some(body) = payload(line, &mut previous) else {
                return Hop::Unknown;
            };
            body
        } else {
            line
        };
        if record != want && !(i == 1 && record.strip_suffix(" (#0)") == Some(want)) {
            return Hop::Unknown;
        }
    }
    if lines.next().is_some() {
        Hop::Unknown
    } else {
        Hop::LocalProxyTunnel
    }
}
