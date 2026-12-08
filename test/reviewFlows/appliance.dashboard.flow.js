import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import Applications from '../page-objects/hetasAdmin/hetas.admin.applianceApplications.page.js'

/**
 * Dashboard count and application list checks shared by journeys that move an application
 * through the review queues. Each starts wherever it is and ends on the page it read.
 */

/**
 * Turns a dashboard count such as "3,358" into a number, checking it is a whole number that is
 * not negative so a blank or garbled count cannot pass as zero.
 *
 * @param {string} text the count as the dashboard shows it
 * @returns {number}
 */
export function parseCount(text) {
  const count = Number(text.replaceAll(',', ''))
  expect(Number.isInteger(count)).toBe(true)
  expect(count).toBeGreaterThanOrEqual(0)
  return count
}

/**
 * Opens the dashboard and reads the three appliance counts.
 *
 * @returns {Promise<{newApplications: number, inProgress: number, records: number}>}
 */
export async function readDashboardCounts() {
  await Dashboard.open()
  await Dashboard.verifyPageLoaded()

  return {
    newApplications: parseCount(
      await Dashboard.getApplianceNewApplicationsCount()
    ),
    inProgress: parseCount(
      await Dashboard.getApplianceInProgressApplicationsCount()
    ),
    records: parseCount(await Dashboard.getApplianceRecordsCount())
  }
}

/**
 * The dashboard counts are exactly `before` plus the given changes; a count with no change listed
 * must be unchanged. Reads the dashboard afresh.
 *
 * @param {{newApplications: number, inProgress: number, records: number}} before
 * @param {{newApplications?: number, inProgress?: number, records?: number}} [changes]
 * @returns the counts read, so a later step can compare against them
 */
export async function verifyCounts(before, changes = {}) {
  const actual = await readDashboardCounts()

  expect(actual).toEqual({
    newApplications: before.newApplications + (changes.newApplications ?? 0),
    inProgress: before.inProgress + (changes.inProgress ?? 0),
    records: before.records + (changes.records ?? 0)
  })
  return actual
}

/**
 * The dashboard New and In progress counts equal the number of applications listed in the Not
 * started and In progress tables, so the dashboard and the lists tell the same story. Appliance
 * records is left out: the records list is paginated and has no single count to compare.
 *
 * @returns the New and In progress counts, as read from the dashboard
 */
export async function verifyCountsMatchLists() {
  const counts = await readDashboardCounts()

  await Applications.open()
  await Applications.verifyPageLoaded()
  expect(await Applications.getNotStartedCount()).toBe(counts.newApplications)
  expect(await Applications.getInProgressCount()).toBe(counts.inProgress)
  return counts
}

/**
 * Where an application sits on the Appliance applications page: in the Not started table with a
 * "Start review" control, in the In progress table with a "Continue review" link and its
 * reviewer, or in neither. It is never in both.
 *
 * @param {string} applicationReference
 * @param {'notStarted'|'inProgress'|'none'} list
 * @param {{reviewer?: string}} [expected] the reviewer an In progress application must show
 */
export async function verifyApplicationList(
  applicationReference,
  list,
  { reviewer } = {}
) {
  await Applications.open()
  await Applications.verifyPageLoaded()

  if (list === 'notStarted') {
    await Applications.verifyApplicationAwaitingReview(applicationReference)
    await Applications.verifyApplicationNotInProgress(applicationReference)
    expect(
      await Applications.getNotStartedActionLabel(applicationReference)
    ).toBe('Start review')
  } else if (list === 'inProgress') {
    await Applications.verifyApplicationInProgress(applicationReference)
    await Applications.verifyApplicationNotAwaitingReview(applicationReference)
    expect(
      await Applications.getInProgressActionLabel(applicationReference)
    ).toBe('Continue review')
    expect(await Applications.getReviewer(applicationReference)).toBe(reviewer)
  } else {
    await Applications.verifyApplicationNotAwaitingReview(applicationReference)
    await Applications.verifyApplicationNotInProgress(applicationReference)
  }
}
