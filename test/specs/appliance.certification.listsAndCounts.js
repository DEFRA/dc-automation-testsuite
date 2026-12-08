import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import { reviewAndAcceptAppliance } from '../reviewFlows/appliance.review.flow.js'
import { submitApplication } from '../reviewFlows/appliance.application.flow.js'
import { verifyOutcomeFor } from '../reviewFlows/appliance.application.decision.flow.js'
import { verifyPendingRecord } from '../reviewFlows/appliance.records.flow.js'
import {
  readDashboardCounts,
  verifyApplicationList,
  verifyCounts,
  verifyCountsMatchLists
} from '../reviewFlows/appliance.dashboard.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import Applications from '../page-objects/hetasAdmin/hetas.admin.applianceApplications.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'

const DATASET = 'listsAndCountsApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

// User A is the signed-in local user; set REVIEWER_A when the environment names them differently
const REVIEWER_A = process.env.REVIEWER_A ?? 'Local developer'

/**
 * EAFEA-376-E2E-012 - starting and finishing a review keeps the application lists and the
 * dashboard counts consistent: the application moves from Not started to In progress under user A
 * (New down by 1, In progress up by 1), then leaves both lists on submit (In progress back down,
 * Appliance records up by the accepted appliances). Counts are compared exactly, so the
 * environment must see no other activity during the run. Tests share one application and run in
 * order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-012 Lists and dashboard counts stay consistent through a review (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const accepted = appliances.filter(({ decision }) => decision === 'accept')

    let applicationReference
    let applicationReviewUrl
    // The counts noted before the review starts, which every later count is measured against
    let baseline
    let names = new Map()

    const nameOf = (appliance) => names.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)

    // The counts while the review is under way: one application moved from New to In progress
    const STARTED = { newApplications: -1, inProgress: 1 }

    beforeEach(() => {
      allure.addFeature('HETAS admin - application lists and dashboard')
      allure.addStory('EAFEA-376-E2E-012 Lists and counts through a review')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: every appliance is to be accepted and the dashboard is available', async () => {
        expect(appliances.length).toBeGreaterThan(0)
        expect(accepted).toHaveLength(appliances.length)

        await Dashboard.open()
        await Dashboard.verifyPageLoaded()
      })

      it('Precondition: the manufacturer submits the application and it is in the Not started list', async () => {
        applicationReference = await submitApplication(application)

        await verifyApplicationList(applicationReference, 'notStarted')
      })

      it('Precondition: the dashboard New, In progress and Appliance records counts are noted', async () => {
        baseline = await readDashboardCounts()

        // The submitted application is itself one of the new applications
        expect(baseline.newApplications).toBeGreaterThanOrEqual(1)
      })

      it('Precondition: the New and In progress counts equal the rows of their tables', async () => {
        await verifyCountsMatchLists()
      })
    })

    describe('Step 2: open Appliance applications', () => {
      labelSeverity('critical')

      it('The application is in the Not started table with a Start review control and every appliance, and not in In progress', async () => {
        await verifyApplicationList(applicationReference, 'notStarted')

        const products =
          await Applications.getNotStartedProducts(applicationReference)
        for (const { modelName } of appliances) {
          expect(products).toContain(modelName)
        }
      })

      it('The dashboard New applications link opens the same list and browsing changes no count', async () => {
        await Dashboard.open()
        await Dashboard.goToNewApplianceApplications()

        await Applications.verifyPageLoaded()
        await Applications.verifyApplicationAwaitingReview(applicationReference)
        await verifyCounts(baseline)
      })
    })

    describe('Step 3: start the review as user A', () => {
      labelSeverity('critical')

      it('Start review opens the application review with every appliance Not started', async () => {
        await Applications.open()
        await Applications.startReview(applicationReference)

        await ApplicationReview.verifyPageLoaded(applicationReference)
        applicationReviewUrl = await browser.getUrl()
        names = new Map()
        for (const { modelName } of appliances) {
          const name = await ApplicationReview.getApplianceName(modelName)
          names.set(modelName, name)
          expect(await ApplicationReview.getApplianceStatus(name)).toBe(
            'Not started'
          )
        }
      })

      it('User A is assigned as the reviewer', async () => {
        await Applications.open()

        await Applications.verifyApplicationInProgress(applicationReference)
        expect(await Applications.getReviewer(applicationReference)).toBe(
          REVIEWER_A
        )
      })
    })

    describe('Step 4: the lists and the dashboard after the review starts', () => {
      labelSeverity('critical')

      it('The application has moved to In progress under user A with a Continue review link and left Not started', async () => {
        await verifyApplicationList(applicationReference, 'inProgress', {
          reviewer: REVIEWER_A
        })
      })

      it('New is down by 1, In progress is up by 1 and Appliance records is unchanged', async () => {
        await verifyCounts(baseline, STARTED)
      })

      it('The New and In progress counts still equal the rows of their tables', async () => {
        await verifyCountsMatchLists()
      })

      it('The dashboard In progress applications link opens the list showing the application under user A', async () => {
        await Dashboard.open()
        await Dashboard.goToInProgressApplianceApplications()

        await Applications.verifyPageLoaded()
        await Applications.verifyApplicationInProgress(applicationReference)
        expect(await Applications.getReviewer(applicationReference)).toBe(
          REVIEWER_A
        )
      })

      it('Negative: continuing the review again keeps user A as reviewer and changes no count', async () => {
        await Applications.open()
        await Applications.continueReview(applicationReference)

        await ApplicationReview.verifyPageLoaded(applicationReference)
        await verifyApplicationList(applicationReference, 'inProgress', {
          reviewer: REVIEWER_A
        })
        await verifyCounts(baseline, STARTED)
      })
    })

    describe('Step 5: complete the review and submit for approval', () => {
      labelSeverity('critical')

      for (const [position, appliance] of accepted.entries()) {
        it(`Accepting appliance ${position + 1} of ${accepted.length} leaves the application In progress and every count unchanged`, async () => {
          await openApplicationReview()

          await reviewAndAcceptAppliance({
            applicationReference,
            applianceName: nameOf(appliance),
            submitted: appliance
          })

          await verifyApplicationList(applicationReference, 'inProgress', {
            reviewer: REVIEWER_A
          })
          await verifyCounts(baseline, STARTED)
        })
      }

      it('Continue lists every accepted appliance and HETAS submits for approval', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await verifyOutcomeFor(appliances, nameOf)
        await Outcome.submitForApproval()
        await Complete.verifyPageLoaded(applicationReference)
      })

      it('The application is removed from both lists', async () => {
        await verifyApplicationList(applicationReference, 'none')
      })

      it('New stays down by 1, In progress is back to its starting value and Appliance records is up by the accepted appliances', async () => {
        await verifyCounts(baseline, {
          newApplications: -1,
          inProgress: 0,
          records: accepted.length
        })
      })

      it('The New and In progress counts still equal the rows of their tables', async () => {
        await verifyCountsMatchLists()
      })

      it('Each accepted appliance has one Pending record, so the records count matches what is listed', async () => {
        for (const appliance of accepted) {
          await verifyPendingRecord({
            modelName: nameOf(appliance),
            applianceName: nameOf(appliance),
            applicationReference
          })
        }
      })

      it('A new browser session shows the same lists and counts', async () => {
        await browser.reloadSession()

        await verifyCounts(baseline, {
          newApplications: -1,
          inProgress: 0,
          records: accepted.length
        })
        await verifyApplicationList(applicationReference, 'none')
        await verifyCountsMatchLists()
      })
    })
  })
}
