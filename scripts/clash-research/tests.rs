mod first_hop;
use first_hop::*;

// Synthetic, deliberately small grammar. No real Git log or HTTP payload.
const TRY: &str = "== Info:   Trying 127.0.0.1:7897...\n";
const UP: &str = "== Info: Connected to 127.0.0.1 (127.0.0.1) port 7897\n";
const CONNECT: &str = "=> Send header: CONNECT github.com:443 HTTP/1.1\n";
const OK: &str = "<= Recv header: HTTP/1.1 200 Connection established\n";
fn sample() -> String {
    [TRY, UP, CONNECT, OK].concat()
}
fn run() -> Run {
    Run {
        key: Key {
            request: 17,
            target: PublicGit::GithubCli,
            proxy_port: 7897,
            start_ms: 500,
        },
        end_ms: 800,
        now_ms: 810,
        state: State::SingleActiveSuccess,
    }
}
fn capture(bytes: &[u8]) -> Capture<'_> {
    Capture {
        key: run().key,
        complete: true,
        bytes,
    }
}
fn check(s: &str) -> Hop {
    first_hop(run(), capture(s.as_bytes()))
}
fn reject(s: &str) {
    assert_eq!(check(s), Hop::Unknown);
}

#[test]
fn trying_only_is_not_a_connection() {
    reject(TRY);
    reject(&format!("{TRY}== Info: Connection refused\n"));
    reject(&format!("{TRY}{CONNECT}{OK}"));
}
#[test]
fn proxy_peer_alone_does_not_bind_the_target() {
    reject(&format!("{TRY}{UP}"));
    reject(&format!("{TRY}{UP}{CONNECT}"));
    reject(&sample().replace("200", "407"));
    reject(&sample().replace("github.com", "gitlab.com"));
    reject(&sample().replace("github.com", "github.com.invalid"));
    reject(&sample().replace(":443 ", ":4430 "));
}
#[test]
fn strict_proxy_positive_for_both_fixed_tasks() {
    assert_eq!(check(&sample()), Hop::LocalProxyTunnel);
    let mut r = run();
    r.key.target = PublicGit::GitlabRunner;
    let s = sample()
        .replace("github.com", "gitlab.com")
        .replace('\n', "\r\n");
    let mut c = capture(s.as_bytes());
    c.key = r.key;
    assert_eq!(first_hop(r, c), Hop::LocalProxyTunnel);
}
#[test]
fn exact_peer_in_both_records() {
    for bad in ["127.0.0.10", "127.0.0.2", "localhost", "[::1]", "192.0.2.8"] {
        reject(&sample().replace("127.0.0.1", bad));
        reject(&sample().replace("(127.0.0.1)", &format!("({bad})")));
    }
    for p in ["78970", "07897", "7898", "+7897", "0"] {
        reject(&sample().replace("7897", p));
        reject(&sample().replace("port 7897", &format!("port {p}")));
    }
}
#[test]
fn ambiguous_unknown_or_wrong_order() {
    let s = sample();
    for line in [
        TRY,
        UP,
        CONNECT,
        OK,
        "== Info: Re-using existing connection\n",
        "unknown\n",
        "\n",
    ] {
        reject(&format!("{s}{line}"));
        reject(&format!("{line}{s}"));
        reject(&format!("{TRY}{line}{UP}{CONNECT}{OK}"));
    }
    reject(&s.repeat(2));
    reject(&format!("{UP}{TRY}{CONNECT}{OK}"));
    reject(&format!("{TRY}{UP}{OK}{CONNECT}"));
    reject(&format!("<= Recv header: X-Synthetic: {s}"));
    reject(&s.replace("== Info: Connected", "<= Recv header: Connected"));
    reject(&s.replace("...", "... failed"));
}
#[test]
fn bytes_are_bounded_and_must_be_complete() {
    let s = sample();
    for n in 0..s.len() {
        reject(&s[..n]);
    }
    reject(&format!("{s}{}\n", "X".repeat(8192)));
    for byte in [0, 0xff, b'\r'] {
        let mut b = s.as_bytes().to_vec();
        b.push(byte);
        assert_eq!(first_hop(run(), capture(&b)), Hop::Unknown);
    }
    let mut c = capture(s.as_bytes());
    c.complete = false;
    assert_eq!(first_hop(run(), c), Hop::Unknown);
}
#[test]
fn capture_must_belong_to_this_attempt() {
    let s = sample();
    let k = run().key;
    for key in [
        Key { request: 18, ..k },
        Key {
            target: PublicGit::GitlabRunner,
            ..k
        },
        Key { start_ms: 499, ..k },
        Key {
            proxy_port: 7898,
            ..k
        },
    ] {
        let mut c = capture(s.as_bytes());
        c.key = key;
        assert_eq!(first_hop(run(), c), Hop::Unknown);
    }
}
#[test]
fn reject_non_active_failed_repeated_stale_and_inverted_runs() {
    let s = sample();
    let r = run();
    for bad in [
        Run {
            state: State::NotActive,
            ..r
        },
        Run {
            state: State::Interrupted,
            ..r
        },
        Run {
            state: State::MultipleOrUnknown,
            ..r
        },
        Run { end_ms: 499, ..r },
        Run { end_ms: 500, ..r },
        Run { now_ms: 799, ..r },
        Run { now_ms: 1801, ..r },
        Run {
            end_ms: 120500,
            now_ms: 120500,
            ..r
        },
        Run {
            key: Key {
                request: 0,
                ..r.key
            },
            ..r
        },
        Run {
            key: Key {
                proxy_port: 0,
                ..r.key
            },
            ..r
        },
        Run {
            now_ms: u64::MAX,
            ..r
        },
    ] {
        let mut c = capture(s.as_bytes());
        c.key = bad.key;
        assert_eq!(first_hop(bad, c), Hop::Unknown);
    }
}

mod model;
mod attribution {
    use super::*;
    use model::*;
    use Verdict::*;

    fn flow() -> Flow {
        Flow {
            key: run().key,
            client_port: 50123,
        }
    }
    fn event() -> Event {
        Event {
            owner: Some(flow()),
            at_ms: 650,
            outcome: Outcome::FinalDirect,
        }
    }
    fn evaluate(
        r: Run,
        trace: &str,
        local: Option<Flow>,
        scope: Scope,
        events: &[Event],
    ) -> Verdict {
        let mut window = Window::default();
        for &e in events {
            window.observe(e);
        }
        window.finish(r, capture(trace.as_bytes()), local, scope)
    }
    fn simulate(es: &[Event]) -> Verdict {
        evaluate(run(), &sample(), Some(flow()), Scope::IsolatedClosed, es)
    }
    #[test]
    fn conditional_singletons_are_distinguishable() {
        assert_eq!(simulate(&[event()]), WouldBeDirect);
        assert_eq!(
            simulate(&[Event {
                outcome: Outcome::FinalPolicy,
                ..event()
            }]),
            WouldBePolicy
        );
    }
    #[test]
    fn identical_weak_view_does_not_prove_ownership() {
        // Two possible worlds, one observation in each. Even the client port is reused.
        let a = event();
        let mut other = flow();
        other.key.request += 1;
        let b = Event {
            owner: Some(other),
            ..a
        };
        let weak = |e: Event| {
            let f = e.owner.unwrap();
            (
                f.key.target,
                f.key.proxy_port,
                f.client_port,
                e.at_ms,
                e.outcome,
            )
        };
        assert!(weak(a) == weak(b));
        assert_eq!(simulate(&[a]), WouldBeDirect);
        assert_eq!(simulate(&[b]), Unknown);
        assert_eq!(simulate(&[Event { owner: None, ..a }]), Unknown);
    }
    #[test]
    fn require_independent_local_flow_and_exact_agreement() {
        let f = flow();
        let k = f.key;
        for wrong in [
            Flow {
                client_port: 0,
                ..f
            },
            Flow {
                client_port: 50124,
                ..f
            },
            Flow {
                key: Key {
                    proxy_port: 7898,
                    ..k
                },
                ..f
            },
            Flow {
                key: Key { start_ms: 499, ..k },
                ..f
            },
            Flow {
                key: Key {
                    target: PublicGit::GitlabRunner,
                    ..k
                },
                ..f
            },
        ] {
            let e = Event {
                owner: Some(wrong),
                ..event()
            };
            assert_eq!(simulate(&[e]), Unknown);
            assert_eq!(
                evaluate(run(), &sample(), Some(wrong), Scope::IsolatedClosed, &[e]),
                if wrong.client_port == 50124 {
                    WouldBeDirect
                } else {
                    Unknown
                }
            );
        }
        assert_eq!(
            evaluate(run(), &sample(), None, Scope::IsolatedClosed, &[event()]),
            Unknown
        );
    }
    #[test]
    fn unknown_or_rule_only_or_nonfinal_is_not_egress() {
        for outcome in [Outcome::Unknown, Outcome::RuleOnly, Outcome::Attempt] {
            assert_eq!(simulate(&[Event { outcome, ..event() }]), Unknown);
        }
    }
    #[test]
    fn no_first_or_last_or_best_match() {
        let a = event();
        assert_eq!(simulate(&[]), Unknown);
        for b in [
            a,
            Event {
                outcome: Outcome::FinalPolicy,
                ..a
            },
            Event {
                outcome: Outcome::Unknown,
                ..a
            },
            Event { at_ms: 499, ..a },
            Event { owner: None, ..a },
        ] {
            for es in [&[a, b][..], &[b, a], &[a, b, a]] {
                assert_eq!(simulate(es), Unknown);
            }
        }
    }
    #[test]
    fn event_must_be_inside_current_monotonic_interval() {
        for at_ms in [0, 499, 500, 800, 801, 810, u64::MAX] {
            assert_eq!(simulate(&[Event { at_ms, ..event() }]), Unknown);
        }
        for at_ms in [501, 799] {
            assert_eq!(simulate(&[Event { at_ms, ..event() }]), WouldBeDirect);
        }
    }
    #[test]
    fn no_source_or_no_trusted_close_cannot_prove_uniqueness() {
        for scope in [Scope::Unavailable, Scope::NotIsolated, Scope::Incomplete] {
            assert_eq!(
                evaluate(run(), &sample(), Some(flow()), scope, &[event()]),
                Unknown
            );
        }
    }
    #[test]
    fn nonqualifying_first_hop_or_run_blocks_even_a_perfect_candidate() {
        let r = run();
        for (bad, s) in [
            (r, TRY),
            (
                Run {
                    state: State::Interrupted,
                    ..r
                },
                &sample()[..],
            ),
            (Run { now_ms: 1801, ..r }, &sample()[..]),
        ] {
            assert_eq!(
                evaluate(bad, s, Some(flow()), Scope::IsolatedClosed, &[event()]),
                Unknown
            );
        }
    }
}

// A second synthetic representation: timestamp + source anchored at byte 0.
// The wall clock is not the key and never establishes freshness.
fn wrapped() -> String {
    sample()
        .replace("port 7897\n", "port 7897 (#0)\n")
        .lines()
        .enumerate()
        .map(|(n, line)| format!("01:02:03.00000{n} http.c:1234              {line}\n"))
        .collect()
}
#[test]
fn git_style_envelope_is_checked_not_searched() {
    let s = wrapped();
    assert_eq!(check(&s), Hop::LocalProxyTunnel);
    assert_eq!(check(&s.replace(" (#0)", "")), Hop::LocalProxyTunnel);
    for bad in [
        "24:02:03.000001",
        "00:60:03.000001",
        "01:02:60.000001",
        "01:02:03.00000x",
        "01:02:03.00001",
        "01:02:03.000009",
        "01:02:03.00000界",
    ] {
        reject(&s.replace("01:02:03.000001", bad));
    }
    for bad in [
        "other.c:1",
        "http.c:0",
        "http.c:+3",
        "http.c:1:header",
        "http.c:11 <= Recv header: X-Synthetic:",
    ] {
        reject(&s.replace("http.c:1234", bad));
    }
    reject(&s.replace("(#0)", "(#1)"));
    reject(&s.replacen("01:02:03.000000 http.c:1234              ", "", 1));
    reject(&s.replace(
        "== Info: Connected",
        "<= Recv header: X: == Info: Connected",
    ));
    reject(&s.repeat(2));
}
#[test]
fn direct_shape_and_failure_then_fallback_remain_unknown() {
    let direct = "== Info:   Trying 192.0.2.10:443...\n== Info: Connected to github.com (192.0.2.10) port 443\n";
    reject(direct);
    reject(&format!("{TRY}== Info: Connection refused\n{direct}"));
    reject(&format!("{direct}{}", sample()));
    reject(&format!("{}{direct}", sample()));
}

#[test]
fn grammar_accepts_only_one_ordered_path_up_to_five_records() {
    // All 3,906 sequences, including the empty sequence, retries and noise.
    let alphabet = [TRY, UP, CONNECT, OK, "== Info: Unknown\n"];
    for len in 0..=5 {
        for mut code in 0..alphabet.len().pow(len) {
            let mut s = String::new();
            for _ in 0..len {
                s.push_str(alphabet[code % alphabet.len()]);
                code /= alphabet.len();
            }
            assert_eq!(check(&s) == Hop::LocalProxyTunnel, s == sample());
        }
    }
}
#[test]
fn corrupt_middle_and_size_limit_even_for_valid_padding() {
    let s = wrapped();
    for byte in [0, 0xff, b'\r'] {
        for n in 0..s.len() {
            let mut b = s.as_bytes().to_vec();
            b[n] = byte;
            assert_eq!(first_hop(run(), capture(&b)), Hop::Unknown);
        }
    }
    let padded = |len: usize| {
        s.replacen(
            "http.c:1234",
            &format!("http.c:1234{}", " ".repeat(len - s.len())),
            1,
        )
    };
    assert_eq!(check(&padded(512)), Hop::LocalProxyTunnel);
    reject(&padded(513));
}
