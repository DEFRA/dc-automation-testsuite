import {
  AWAITING,
  CERTIFIED,
  COUNTRIES,
  HISTORY,
  HISTORY_DATE_PATTERN,
  LIST_STATUS,
  NOT_CERTIFIED_DATE,
  RECORD_STATE,
  SYSTEM_ACTOR
} from '../testData/appliance.certification.status.data.js'
import { findRecord } from './appliance.records.flow.js'
import Records from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecords.page.js'
import Record from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecordDetail.page.js'
import SetStatus from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.setCertificationStatus.page.js'
import DisplayStatus from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.changeDisplayStatus.page.js'
import History from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.actionHistory.page.js'

/**
 * Post-approval record management shared by journeys that certify countries and hide or restore
 * an appliance. Each step starts and ends on the appliance record page unless stated otherwise.
 */

// Today in UK time in both forms the admin shows dates: 07/12/2026 and 7 December 2026
const todayInUk = () => {
  const now = new Date()
  const timeZone = 'Europe/London'
  return [
    now.toLocaleDateString('en-GB', { timeZone }),
    now.toLocaleDateString('en-GB', {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  ]
}

// The overall record states and whether each publishes the listing
const STATE_CHECKS = {
  pending: { status: RECORD_STATE.pending, listed: false },
  live: { status: RECORD_STATE.live, listed: true },
  hidden: { status: RECORD_STATE.hidden, listed: false }
}

/** Opens the appliance's record from the records list and returns the name the record shows. */
export async function openRecord(modelName) {
  await findRecord(modelName)
  await Records.viewByName(modelName)

  await Record.verifyPageLoaded(modelName)
  return Record.getApplianceName()
}

/** Every country shows its expected status. */
export async function verifyCountryStatuses(expected) {
  for (const country of COUNTRIES) {
    await Record.verifyCountryStatus(country, expected[country])
  }
}

/**
 * Each country's Date first certified column: today's date for a Certified country and
 * "Not certified" for one that is Awaiting decision or Uncertified.
 *
 * @param {Record<string, string>} statuses the status every country should show
 */
export async function verifyCertifiedDates(statuses) {
  for (const country of COUNTRIES) {
    const date = await Record.getCountryCertifiedDate(country)
    if (statuses[country] === CERTIFIED) {
      expect(todayInUk()).toContain(date)
    } else {
      expect(date).toBe(NOT_CERTIFIED_DATE)
    }
  }
}

/**
 * Each country's Date first certified column against what is expected of it: 'today' for a
 * country just certified, 'none' for one never certified ("Not certified"), and 'unchanged' for
 * one uncertified after being certified, which keeps the date it had. A same-day run cannot tell a
 * new date from the old one, so 'today' checks the date is today's, in a valid format.
 *
 * @param {Record<string, 'today'|'none'|'unchanged'>} expected one entry per country
 * @param {Record<string, string>} [previous] the date each country showed when last certified
 */
export async function verifyDatesFirstCertified(expected, previous = {}) {
  for (const country of COUNTRIES) {
    const date = await Record.getCountryCertifiedDate(country)
    const kind = expected[country]

    if (kind === 'today') {
      expect(todayInUk()).toContain(date)
    } else if (kind === 'none') {
      expect(date).toBe(NOT_CERTIFIED_DATE)
    } else if (kind === 'unchanged') {
      expect(previous[country]).toBeDefined()
      expect(previous[country]).not.toBe(NOT_CERTIFIED_DATE)
      expect(date).toBe(previous[country])
    } else {
      throw new Error(`Unknown date expectation "${kind}" for ${country}`)
    }
  }
}

/**
 * The record is in the given overall state: its status and the public listing link. The Hide or
 * Make live control is offered only while a country is Certified, so a live record offers Hide, a
 * hidden one offers Make live, and neither is offered when no country is Certified.
 *
 * @param {'pending'|'live'|'hidden'} state
 */
export async function verifyRecordState(state) {
  const { status, listed } = STATE_CHECKS[state]
  const statuses = []
  for (const country of COUNTRIES) {
    statuses.push(await Record.getCountryStatus(country))
  }
  const canToggleVisibility = statuses.includes(CERTIFIED)

  await Record.verifyApplianceStatus(status)
  if (listed) {
    await Record.verifyPublicListingAvailable()
  } else {
    await Record.verifyPublicListingNotAvailable()
  }
  await Record.verifyHideOffered(state === 'live' && canToggleVisibility)
  await Record.verifyMakeLiveOffered(state === 'hidden' && canToggleVisibility)
}

/** The records list shows the appliance once, under the status filter for the state and no other. */
export async function verifyListedOnlyUnder(modelName, state) {
  for (const [key, status] of Object.entries(LIST_STATUS)) {
    await Records.open()
    await Records.searchByStatus(modelName, status)
    if (key === state) {
      await Records.verifyRecordListedByName(modelName)
      expect(await Records.countRowsByName(modelName)).toBe(1)
    } else {
      await Records.verifyNoRecordsFound()
    }
  }
}

/**
 * Opens the country's approval page from the record and checks it matches the country's current
 * status. Returns that status.
 */
async function openCountryStatusPage(recordName, country) {
  const current = await Record.getCountryStatus(country)

  await Record.changeCertification(country)
  await SetStatus.verifyPageLoaded(country, recordName, current)
  await SetStatus.verifyCurrentStatus(current)
  return current
}

/**
 * Sets one country's status from its Change link, and checks the record then shows it (with
 * today's date when certified). A country Awaiting decision is set with Certified/Uncertified; a
 * decided one is only offered a switch to the other status, answered Yes.
 */
export async function setCountryStatus(recordName, country, status) {
  const before = await openCountryStatusPage(recordName, country)

  if (before === AWAITING) {
    if (status === CERTIFIED) {
      await SetStatus.selectCertified()
    } else {
      await SetStatus.selectUncertified()
    }
  } else {
    expect(before).not.toBe(status)
    await SetStatus.verifyChangeQuestion(country, status)
    await SetStatus.answerYes()
  }
  await SetStatus.confirm()

  await Record.verifyPageLoaded(recordName)
  await Record.verifyCountryStatus(country, status)
  if (status === CERTIFIED) {
    expect(todayInUk()).toContain(await Record.getCountryCertifiedDate(country))
  }
}

/** Chooses to change the country's status, then cancels: its status is unchanged. */
export async function cancelCountryStatusChange(recordName, country, status) {
  const before = await openCountryStatusPage(recordName, country)
  if (before === AWAITING) {
    if (status === CERTIFIED) {
      await SetStatus.selectCertified()
    } else {
      await SetStatus.selectUncertified()
    }
  } else {
    await SetStatus.answerYes()
  }
  await SetStatus.cancel()

  await Record.verifyPageLoaded(recordName)
  await Record.verifyCountryStatus(country, before)
}

/** Answering No to switching a decided country's status leaves it as it was. */
export async function declineCountryStatusChange(recordName, country) {
  const before = await openCountryStatusPage(recordName, country)
  expect(before).not.toBe(AWAITING)
  await SetStatus.answerNo()
  await SetStatus.confirm()

  await Record.verifyPageLoaded(recordName)
  await Record.verifyCountryStatus(country, before)
}

/** Confirming without choosing an answer is refused and nothing changes. */
export async function verifyCountryAnswerRequired(recordName, country) {
  const before = await openCountryStatusPage(recordName, country)
  await SetStatus.confirm()

  await SetStatus.verifyPageLoaded(country, recordName, before)
  await SetStatus.verifyErrorShown('Please select an option')
  await SetStatus.cancel()
  await Record.verifyPageLoaded(recordName)
  await Record.verifyCountryStatus(country, before)
}

/** Opens the Hide confirmation page from a live record. */
async function openHidePage(recordName) {
  await Record.verifyHideOffered(true)
  await Record.hide()

  await DisplayStatus.verifyHidePageLoaded(recordName)
}

/** Hides a live appliance: it leaves the public list and Make live is offered instead. */
export async function hideAppliance(recordName) {
  await openHidePage(recordName)
  await DisplayStatus.answerYes()
  await DisplayStatus.confirm()

  await Record.verifyPageLoaded(recordName)
  await verifyRecordState('hidden')
}

/** Cancelling Hide, or answering No, leaves the appliance Live. */
export async function declineHide(recordName, { byCancelling }) {
  await openHidePage(recordName)
  if (byCancelling) {
    await DisplayStatus.cancel()
  } else {
    await DisplayStatus.answerNo()
    await DisplayStatus.confirm()
  }

  await Record.verifyPageLoaded(recordName)
  await verifyRecordState('live')
}

/** Confirming Hide without an answer is refused and the appliance stays Live. */
export async function verifyHideAnswerRequired(recordName) {
  await openHidePage(recordName)
  await DisplayStatus.confirm()

  await DisplayStatus.verifyHidePageLoaded(recordName)
  await DisplayStatus.verifyErrorShown(
    'Select yes if you want this appliance to be hidden from the public list'
  )
  await DisplayStatus.cancel()
  await Record.verifyPageLoaded(recordName)
  await verifyRecordState('live')
}

/**
 * With no certified country a hidden appliance cannot be restored: Make live is unavailable, or
 * refused, and the record stays hidden and off the public list.
 */
export async function verifyRestoreRefused(recordUrl, recordName) {
  if (await Record.makeLiveButton.isClickable()) {
    await Record.makeLive()
  }

  await browser.url(recordUrl)
  await Record.verifyPageLoaded(recordName)
  await verifyRecordState('hidden')
}

/**
 * "View public listing" opens the listing in a new tab at /appliance-list/{record id}. Switches
 * to that tab and returns the record tab's handle, to give back to closePublicListing.
 */
export async function openPublicListing(recordUrl) {
  const recordId = new URL(recordUrl).pathname.split('/').at(-1)
  const recordHandle = await browser.getWindowHandle()

  await Record.openPublicListing()
  await browser.waitUntil(
    async () => (await browser.getWindowHandles()).length > 1,
    { timeoutMsg: 'View public listing did not open a new tab' }
  )
  const handles = await browser.getWindowHandles()
  await browser.switchToWindow(
    handles.find((handle) => handle !== recordHandle)
  )

  await expect(browser).toHaveUrl(
    expect.stringContaining(`/appliance-list/${recordId}`)
  )
  return recordHandle
}

/** Closes the public listing tab and returns to the record. */
export async function closePublicListing(recordHandle) {
  await browser.closeWindow()
  await browser.switchToWindow(recordHandle)
}

/** The public listing page names the appliance and the certified countries and none of the others. */
export async function verifyPublicListing({
  recordUrl,
  publicUrl,
  name,
  certified,
  notCertified = []
}) {
  await browser.url(publicUrl)
  const text = await $('body').getText()

  expect(text).toContain(name)
  for (const country of certified) {
    expect(text).toContain(country)
  }
  for (const country of notCertified) {
    expect(text).not.toContain(country)
  }
  await browser.url(recordUrl)
}

/** The listing that was public no longer shows the appliance. */
export async function verifyNotPubliclyListed({ recordUrl, publicUrl, name }) {
  await browser.url(publicUrl)
  expect(await $('body').getText()).not.toContain(name)

  await browser.url(recordUrl)
}

/** Every action on the record's history, in the table's order; returns to the record. */
export async function readHistory(recordName) {
  await Record.viewDetail('Action history')
  await History.verifyPageLoaded(recordName)
  const entries = await History.getEntries()
  await History.returnToRecord()

  await Record.verifyPageLoaded(recordName)
  return entries
}

/**
 * The history shows exactly the expected rows, oldest first, each by the right actor (the system,
 * or one and the same user) and dated. The page lists newest first, which is taken from where
 * acceptance sits.
 *
 * @param {{action: RegExp, actor: 'user'|'system'}[]} expected
 * @returns the entries oldest first
 */
export function verifyHistory(entries, expected) {
  const accepted = entries.findIndex(({ action }) =>
    HISTORY.accepted.action.test(action)
  )
  expect(accepted).not.toBe(-1)
  const chronological =
    accepted === entries.length - 1 && entries.length > 1
      ? [...entries].reverse()
      : entries

  const problems = []
  const users = new Set()
  let position = 0
  for (const { action, actor } of expected) {
    const row = chronological[position]
    if (!row || !action.test(row.action)) {
      problems.push({ expected: String(action), actual: row?.action })
      break
    }
    if (actor === 'system' && row.completedBy !== SYSTEM_ACTOR) {
      problems.push({
        action: row.action,
        expectedActor: SYSTEM_ACTOR,
        actual: row.completedBy
      })
    }
    if (actor === 'user') {
      users.add(row.completedBy)
    }
    position += 1
  }
  expect(problems).toEqual([])
  expect(chronological.slice(position).map(({ action }) => action)).toEqual([])
  // The signed-in user made every change, so every user row names them and not the system
  expect([...users]).toHaveLength(1)
  expect(users.has(SYSTEM_ACTOR) || users.has('')).toBe(false)
  for (const { date } of chronological) {
    expect(date).toMatch(HISTORY_DATE_PATTERN)
  }
  return chronological
}
