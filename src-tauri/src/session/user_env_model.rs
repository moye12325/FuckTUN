//! Test-only, in-memory model of the four HKCU\Environment proxy values.

use std::rc::Rc;

#[derive(Clone, Default, PartialEq, Eq)]
enum Value {
    #[default]
    Missing,
    Sz(String),
    ExpandSz(String),
    Unsupported,
}

// Fixed slots: HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, NO_PROXY. No arbitrary keys.
type Snapshot = [Value; 4];

#[derive(Debug, PartialEq, Eq)]
enum Action {
    Create,
    FillEmpty,
    Keep,
    Update,
    Conflict,
}

#[derive(Debug, PartialEq, Eq)]
enum Error {
    InvalidPort,
    Conflict,
    Changed,
    NothingToUndo,
}

// Only actions and errors are printable. Keep typed snapshots private and unexpanded.
struct Preview {
    actions: [Action; 4],
    before: Snapshot,
    after: Snapshot,
    revision: Rc<()>,
}

#[derive(Default)]
struct Session {
    values: Snapshot,
    history: Vec<Preview>,
    // A fresh identity per session and transition, even if undo restores equal values.
    revision: Rc<()>,
}

impl Session {
    fn check_current(&self) -> Result<(), Error> {
        if self.history.last().is_some_and(|p| p.after != self.values) {
            return Err(Error::Changed);
        }
        Ok(())
    }

    fn preview(&self, port: u16) -> Result<Preview, Error> {
        if port == 0 {
            return Err(Error::InvalidPort);
        }
        self.check_current()?;
        let proxy = format!("http://127.0.0.1:{port}");
        let targets: [&str; 4] = [&proxy, &proxy, &proxy, "localhost,127.0.0.1,::1"];
        let mut after = self.values.clone();
        let actions = std::array::from_fn(|i| {
            let action = match &self.values[i] {
                Value::Missing => Action::Create,
                Value::Sz(v) | Value::ExpandSz(v) if v.is_empty() => Action::FillEmpty,
                Value::Sz(v) | Value::ExpandSz(v) if v == targets[i] => return Action::Keep,
                // Matching a pre-existing value never grants permission to replace it.
                Value::Sz(_) if self.history.iter().any(|p| p.before[i] != p.after[i]) => {
                    Action::Update
                }
                _ => return Action::Conflict,
            };
            after[i] = Value::Sz(targets[i].into());
            action
        });
        Ok(Preview {
            actions,
            before: self.values.clone(),
            after,
            revision: self.revision.clone(),
        })
    }

    fn confirm(&mut self, plan: Preview) -> Result<(), Error> {
        if !Rc::ptr_eq(&self.revision, &plan.revision) || self.values != plan.before {
            return Err(Error::Changed);
        }
        if plan.actions.contains(&Action::Conflict) {
            return Err(Error::Conflict);
        }
        if plan.before != plan.after {
            self.values = plan.after.clone();
            self.revision = Rc::new(());
            self.history.push(plan);
            if self.history.len() > 20 {
                self.history.remove(0);
            }
        }
        Ok(())
    }

    fn undo(&mut self) -> Result<(), Error> {
        self.check_current()?;
        self.values = self.history.pop().ok_or(Error::NothingToUndo)?.before;
        self.revision = Rc::new(());
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::{Action::*, Error, Session, Value::*};

    #[test]
    fn preview_is_read_only_and_undo_restores_missing_and_both_empty_types() {
        let mut s = Session {
            values: [Missing, Sz(String::new()), ExpandSz(String::new()), Missing],
            ..Session::default()
        };
        let original = s.values.clone();
        let plan = s.preview(7897).unwrap();
        assert_eq!(plan.actions, [Create, FillEmpty, FillEmpty, Create]);
        assert!(s.values == original);
        let stale = s.preview(7898).unwrap();
        s.confirm(plan).unwrap();
        let proxy = Sz("http://127.0.0.1:7897".into());
        assert!(
            s.values
                == [
                    proxy.clone(),
                    proxy.clone(),
                    proxy,
                    Sz("localhost,127.0.0.1,::1".into())
                ]
        );
        s.undo().unwrap();
        assert_eq!(s.confirm(stale), Err(Error::Changed));
        assert!(s.values == original);
        assert_eq!(s.undo(), Err(Error::NothingToUndo));
    }

    #[test]
    fn conflicts_are_redacted_and_block_the_whole_set() {
        let mut s = Session::default();
        assert!(matches!(s.preview(0), Err(Error::InvalidPort)));
        s.values = [
            Missing,
            ExpandSz("%SYNTHETIC%".into()),
            Unsupported,
            Sz("example.invalid".into()),
        ];
        let original = s.values.clone();
        let plan = s.preview(7897).unwrap();
        assert_eq!(plan.actions, [Create, Conflict, Conflict, Conflict]);
        assert_eq!(s.confirm(plan), Err(Error::Conflict));
        assert!(s.values == original);
        assert_eq!(s.undo(), Err(Error::NothingToUndo));
    }

    #[test]
    fn matching_existing_proxy_is_not_claimed_by_the_session() {
        let mut s = Session::default();
        s.values[0] = Sz("http://127.0.0.1:7897".into());
        s.values[1] = ExpandSz("http://127.0.0.1:7897".into());
        let original = s.values.clone();
        let plan = s.preview(7897).unwrap();
        assert_eq!(plan.actions, [Keep, Keep, Create, Create]);
        s.confirm(plan).unwrap();
        assert!(s.values[..2] == original[..2]);
        assert_eq!(
            s.preview(7898).unwrap().actions,
            [Conflict, Conflict, Update, Keep]
        );
        assert_eq!(s.confirm(s.preview(7898).unwrap()), Err(Error::Conflict));
        s.undo().unwrap();
        assert!(s.values == original);
    }

    #[test]
    fn stale_preview_is_rejected_even_for_a_type_only_edit() {
        let mut s = Session::default();
        s.values[3] = Sz(String::new());
        let plan = s.preview(7897).unwrap();
        s.values[3] = ExpandSz(String::new());
        let edited = s.values.clone();
        assert_eq!(s.confirm(plan), Err(Error::Changed));
        assert!(s.values == edited);
        assert_eq!(s.undo(), Err(Error::NothingToUndo));
    }

    #[test]
    fn external_edits_block_updates_and_undo_without_popping_history() {
        let mut s = Session::default();
        s.confirm(s.preview(7897).unwrap()).unwrap();
        let applied = s.values.clone();
        for edit in [
            Missing,
            Sz("example.invalid".into()),
            ExpandSz("localhost,127.0.0.1,::1".into()),
        ] {
            s.values[3] = edit;
            let edited = s.values.clone();
            assert!(matches!(s.preview(7898), Err(Error::Changed)));
            assert_eq!(s.undo(), Err(Error::Changed));
            assert!(s.values == edited);
        }
        s.values = applied;
        s.undo().unwrap();
        assert!(s.values == super::Snapshot::default());
    }

    #[test]
    fn another_session_does_not_inherit_update_or_undo_rights() {
        let mut s = Session::default();
        s.confirm(s.preview(7897).unwrap()).unwrap();
        let plan = s.preview(7898).unwrap();
        let mut other = Session {
            values: s.values.clone(),
            ..Session::default()
        };
        assert_eq!(other.undo(), Err(Error::NothingToUndo));
        assert_eq!(other.confirm(plan), Err(Error::Changed));
        assert!(other.values == s.values);
    }

    #[test]
    fn only_real_changes_use_the_twenty_session_undo_slots() {
        let mut s = Session::default();
        s.confirm(s.preview(7900).unwrap()).unwrap();
        for port in 7901..=7920 {
            let plan = s.preview(port).unwrap();
            assert_eq!(plan.actions, [Update, Update, Update, Keep]);
            s.confirm(plan).unwrap();
        }
        let same = s.preview(7920).unwrap();
        assert_eq!(same.actions, [Keep, Keep, Keep, Keep]);
        s.confirm(same).unwrap();
        for port in (7900..7920).rev() {
            s.undo().unwrap();
            assert!(s.values[0] == Sz(format!("http://127.0.0.1:{port}")));
        }
        assert_eq!(s.undo(), Err(Error::NothingToUndo));
    }
}
