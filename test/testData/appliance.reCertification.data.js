import {
  AWAITING,
  CERTIFIED,
  UNCERTIFIED,
  state
} from './appliance.certification.status.data.js'

/**
 * The country changes for re-certification and restore on one record, in order. Each states the
 * status every country shows afterwards, the record state, and what each country's Date first
 * certified shows: 'today' for a country just certified, 'none' for one never certified, and
 * 'unchanged' for one uncertified after being certified (it keeps the date it had).
 */

const TODAY = 'today'
const NONE = 'none'
const UNCHANGED = 'unchanged'

const dates = (england, scotland, wales, northernIreland) => ({
  England: england,
  Scotland: scotland,
  Wales: wales,
  'Northern Ireland': northernIreland
})

// Step 1: the first Certified decision makes the Pending record Live with only England Certified
export const LIVE_RECORD = {
  country: 'England',
  status: CERTIFIED,
  description: 'the first Certified decision makes the record Live',
  expected: state(CERTIFIED, AWAITING, AWAITING, AWAITING),
  dates: dates(TODAY, NONE, NONE, NONE),
  recordState: 'live'
}

export const RE_CERTIFICATION_CHANGES = [
  {
    step: 2,
    country: 'England',
    status: UNCERTIFIED,
    description: 'uncertifying the only Certified country hides the record',
    expected: state(UNCERTIFIED, AWAITING, AWAITING, AWAITING),
    dates: dates(UNCHANGED, NONE, NONE, NONE),
    recordState: 'hidden'
  },
  {
    step: 2,
    country: 'England',
    status: CERTIFIED,
    description:
      'certifying it again makes the record Live with a certified date',
    expected: state(CERTIFIED, AWAITING, AWAITING, AWAITING),
    dates: dates(TODAY, NONE, NONE, NONE),
    recordState: 'live'
  },
  {
    step: 3,
    country: 'England',
    status: UNCERTIFIED,
    description: 'uncertifying the only Certified country hides the record',
    expected: state(UNCERTIFIED, AWAITING, AWAITING, AWAITING),
    dates: dates(UNCHANGED, NONE, NONE, NONE),
    recordState: 'hidden'
  },
  {
    step: 4,
    country: 'Scotland',
    status: CERTIFIED,
    description:
      'certifying another country restores the record to Live while England stays Uncertified',
    expected: state(UNCERTIFIED, CERTIFIED, AWAITING, AWAITING),
    dates: dates(UNCHANGED, TODAY, NONE, NONE),
    recordState: 'live'
  },
  {
    step: 5,
    country: 'Wales',
    status: CERTIFIED,
    description: 'certifying a second country keeps the record Live',
    expected: state(UNCERTIFIED, CERTIFIED, CERTIFIED, AWAITING),
    dates: dates(UNCHANGED, UNCHANGED, TODAY, NONE),
    recordState: 'live'
  },
  {
    step: 5,
    country: 'England',
    status: CERTIFIED,
    description: 'certifying England again keeps the record Live',
    expected: state(CERTIFIED, CERTIFIED, CERTIFIED, AWAITING),
    dates: dates(TODAY, UNCHANGED, UNCHANGED, NONE),
    recordState: 'live'
  }
]
