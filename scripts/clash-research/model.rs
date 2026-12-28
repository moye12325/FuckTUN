//! Counterfactual model only. Not a protocol, controller adapter or product verdict.
use crate::first_hop::*;
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Flow {
    pub key: Key,
    pub client_port: u16,
}
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    FinalDirect,
    FinalPolicy,
    RuleOnly,
    Attempt,
    Unknown,
}
#[derive(Clone, Copy)]
pub struct Event {
    pub owner: Option<Flow>,
    pub at_ms: u64,
    pub outcome: Outcome,
}
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Scope {
    Unavailable,
    NotIsolated,
    Incomplete,
    IsolatedClosed,
}
#[derive(Debug, PartialEq, Eq)]
pub enum Verdict {
    Unknown,
    WouldBeDirect,
    WouldBePolicy,
}
// There is intentionally no collection, deserialization, log, or name field.
// Scope and ownership are hypotheses, not inferred from a host, port or time.
#[derive(Default)]
enum Count {
    #[default]
    Empty,
    One(Event),
    Many,
}

#[derive(Default)]
pub struct Window(Count);
impl Window {
    /// One synthetic, pre-scoped observation. Never filter before counting.
    pub fn observe(&mut self, event: Event) {
        self.0 = match self.0 {
            Count::Empty => Count::One(event),
            Count::One(_) | Count::Many => Count::Many,
        };
    }

    /// Consume the whole window. A partial window never yields a tentative match.
    #[must_use]
    pub fn finish(
        self,
        run: Run,
        trace: Capture<'_>,
        local: Option<Flow>,
        scope: Scope,
    ) -> Verdict {
        let (Scope::IsolatedClosed, Some(flow), Count::One(e)) = (scope, local, self.0) else {
            return Verdict::Unknown;
        };
        if flow.client_port == 0
            || flow.key != run.key
            || e.owner != Some(flow)
            || e.at_ms <= run.key.start_ms
            || e.at_ms >= run.end_ms
            || first_hop(run, trace) != Hop::LocalProxyTunnel
        {
            return Verdict::Unknown;
        }
        match e.outcome {
            Outcome::FinalDirect => Verdict::WouldBeDirect,
            Outcome::FinalPolicy => Verdict::WouldBePolicy,
            Outcome::RuleOnly | Outcome::Attempt | Outcome::Unknown => Verdict::Unknown,
        }
    }
}
