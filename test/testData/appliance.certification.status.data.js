import {
  COUNTRIES,
  REJECTION_DATE_PATTERN,
  historyActions,
  recordStatus
} from './appliance.outcome.messages.js'

/**
 * Labels, wording and the country status sequence for managing a record after approval. Wording
 * the admin may phrase differently (hidden state, uncertify/hide/restore history) is matched by
 * pattern here, in one place, so a copy change is a one-line fix.
 */

export { COUNTRIES }

export const CERTIFIED = 'Certified'
export const UNCERTIFIED = 'Uncertified'
export const AWAITING = 'Awaiting decision'

// The public listing pages are not working yet: set VERIFY_PUBLIC_LISTING=true to check them
export const PUBLIC_LISTING_ENABLED =
  process.env.VERIFY_PUBLIC_LISTING === 'true'

// Overall record status shown under the appliance name
export const RECORD_STATE = {
  pending: recordStatus.accepted,
  live: 'Live on public list',
  hidden: /^Hidden/i
}

// Status shown for the record in the records list, which is also its status filter
export const LIST_STATUS = {
  pending: 'Pending',
  live: 'Live',
  hidden: 'Hidden'
}

const entry = (action, actor) => ({ action, actor })

export const SYSTEM_ACTOR = 'System'

// Long date as the history shows it, e.g. "7 December 2026"
export const HISTORY_DATE_PATTERN = REJECTION_DATE_PATTERN

/**
 * Each row of the action history: its wording and who completes it. 'user' is the signed-in user
 * and 'system' is System. The system adds its own Live and Hidden rows when a user's action takes
 * a record Live, or takes a Live record to Hidden; hiding by hand is the user's own row.
 */
export const HISTORY = {
  accepted: entry(new RegExp(`^${historyActions.accepted}$`), 'user'),
  sent: entry(new RegExp(`^${historyActions.sent}$`), 'system'),
  certified: (country) =>
    entry(new RegExp(`^Certified on behalf of ${country}$`), 'user'),
  uncertified: (country) =>
    entry(new RegExp(`^Uncertified on behalf of ${country}$`), 'user'),
  live: entry(/^Live on public list$/, 'system'),
  hidden: entry(/^Hidden from public list$/, 'system'),
  hide: entry(/^Hidden from public list$/, 'user')
}

/**
 * The country changes made on the first appliance, in order. Each states the status every
 * country should show afterwards, which also pins what a change must leave untouched.
 */
export const state = (england, scotland, wales, northernIreland) => ({
  England: england,
  Scotland: scotland,
  Wales: wales,
  'Northern Ireland': northernIreland
})

export const JOURNEY_CHANGES = [
  {
    country: 'Scotland',
    status: CERTIFIED,
    description: 'certifying a second country',
    expected: state(CERTIFIED, CERTIFIED, AWAITING, AWAITING)
  },
  {
    country: 'Wales',
    status: UNCERTIFIED,
    description: 'declining a country that was never certified',
    expected: state(CERTIFIED, CERTIFIED, UNCERTIFIED, AWAITING)
  },
  {
    country: 'Northern Ireland',
    status: CERTIFIED,
    description: 'certifying the last undecided country',
    expected: state(CERTIFIED, CERTIFIED, UNCERTIFIED, CERTIFIED)
  },
  {
    country: 'Scotland',
    status: UNCERTIFIED,
    description: 'uncertifying a certified country',
    expected: state(CERTIFIED, UNCERTIFIED, UNCERTIFIED, CERTIFIED)
  },
  {
    country: 'Scotland',
    status: CERTIFIED,
    description: 're-certifying an uncertified country',
    expected: state(CERTIFIED, CERTIFIED, UNCERTIFIED, CERTIFIED)
  }
]

// Made while the record is manually hidden; one country always stays Certified
export const HIDDEN_CHANGES = [
  {
    country: 'Northern Ireland',
    status: UNCERTIFIED,
    expected: state(CERTIFIED, CERTIFIED, UNCERTIFIED, UNCERTIFIED)
  },
  {
    country: 'Scotland',
    status: UNCERTIFIED,
    expected: state(CERTIFIED, UNCERTIFIED, UNCERTIFIED, UNCERTIFIED)
  },
  {
    country: 'Scotland',
    status: CERTIFIED,
    expected: state(CERTIFIED, CERTIFIED, UNCERTIFIED, UNCERTIFIED)
  }
]

export const FIRST_CERTIFIED_COUNTRY = 'England'
export const ALL_AWAITING = state(AWAITING, AWAITING, AWAITING, AWAITING)

// Shown in Date first certified for a country that is Awaiting decision or Uncertified
export const NOT_CERTIFIED_DATE = 'Not certified'

/**
 * Decisions on a Pending record, in order. Uncertifying a country hides the record and certifying
 * one makes it Live; countries not yet decided stay Awaiting decision throughout.
 */
export const NON_CERTIFIED_CHANGES = [
  {
    country: 'England',
    status: UNCERTIFIED,
    description: 'the first decision is Uncertified',
    expected: state(UNCERTIFIED, AWAITING, AWAITING, AWAITING),
    recordState: 'hidden'
  },
  {
    country: 'Scotland',
    status: UNCERTIFIED,
    description: 'a second Uncertified decision',
    expected: state(UNCERTIFIED, UNCERTIFIED, AWAITING, AWAITING),
    recordState: 'hidden'
  },
  {
    country: 'Wales',
    status: CERTIFIED,
    description: 'the first Certified decision',
    expected: state(UNCERTIFIED, UNCERTIFIED, CERTIFIED, AWAITING),
    recordState: 'live'
  }
]

/**
 * Third appliance, never hidden by hand (visible by default). With no country Certified the
 * record is Hidden with no Hide/Make live control, whether a country is Uncertified from Pending
 * or the last Certified one is uncertified; one Certified country makes it Live again.
 */
export const SINGLE_COUNTRY_CHANGES = [
  {
    country: 'Wales',
    status: UNCERTIFIED,
    description: 'uncertifying a country from Pending hides the record',
    expected: state(AWAITING, AWAITING, UNCERTIFIED, AWAITING),
    recordState: 'hidden'
  },
  {
    country: FIRST_CERTIFIED_COUNTRY,
    status: CERTIFIED,
    description: 'certifying a country makes a hidden record Live',
    expected: state(CERTIFIED, AWAITING, UNCERTIFIED, AWAITING),
    recordState: 'live'
  },
  {
    country: FIRST_CERTIFIED_COUNTRY,
    status: UNCERTIFIED,
    description: 'uncertifying the only certified country hides the record',
    expected: state(UNCERTIFIED, AWAITING, UNCERTIFIED, AWAITING),
    recordState: 'hidden',
    restoreRefused: true
  },
  {
    country: FIRST_CERTIFIED_COUNTRY,
    status: CERTIFIED,
    description: 're-certifying the country makes the record Live again',
    expected: state(CERTIFIED, AWAITING, UNCERTIFIED, AWAITING),
    recordState: 'live'
  }
]

/**
 * Fourth appliance, hidden by hand. Once no country is Certified it is Hidden with no control,
 * and certifying a country then makes it Live again, taking the hide with it.
 */
export const MANUAL_HIDE_CHANGES = [
  {
    country: FIRST_CERTIFIED_COUNTRY,
    status: UNCERTIFIED,
    description: 'uncertifying the only certified country',
    expected: state(UNCERTIFIED, AWAITING, AWAITING, AWAITING),
    recordState: 'hidden'
  },
  {
    country: FIRST_CERTIFIED_COUNTRY,
    status: CERTIFIED,
    description: 're-certifying the country makes the record Live again',
    expected: state(CERTIFIED, AWAITING, AWAITING, AWAITING),
    recordState: 'live'
  }
]

const historyFor = ({ country, status }) =>
  status === CERTIFIED
    ? HISTORY.certified(country)
    : HISTORY.uncertified(country)

// The row the system adds when a status change follows a user's action. A Pending record that
// becomes Hidden (a country uncertified) gets none.
const systemRows = (from, to) => {
  if (from === to) {
    return []
  }
  if (to === 'live') {
    return [HISTORY.live]
  }
  return from === 'live' ? [HISTORY.hidden] : []
}

// Each change's row followed by the system row for any status change it caused
const historyOf = (changes, startState) => {
  let previous = startState
  return changes.flatMap((change) => {
    const next = change.recordState ?? previous
    const rows = [historyFor(change), ...systemRows(previous, next)]
    previous = next
    return rows
  })
}

/** Every row each appliance's history must show, oldest first and nothing else. */
export const JOURNEY_HISTORY = [
  HISTORY.accepted,
  HISTORY.sent,
  HISTORY.certified(FIRST_CERTIFIED_COUNTRY),
  HISTORY.live,
  ...historyOf(JOURNEY_CHANGES, 'live'),
  HISTORY.hide,
  ...historyOf(HIDDEN_CHANGES, 'hidden')
]

export const SINGLE_COUNTRY_HISTORY = [
  HISTORY.accepted,
  HISTORY.sent,
  ...historyOf(SINGLE_COUNTRY_CHANGES, 'pending')
]

export const MANUAL_HIDE_HISTORY = [
  HISTORY.accepted,
  HISTORY.sent,
  HISTORY.certified(FIRST_CERTIFIED_COUNTRY),
  HISTORY.live,
  HISTORY.hide,
  ...historyOf(MANUAL_HIDE_CHANGES, 'hidden')
]
