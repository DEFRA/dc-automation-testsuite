import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import {
  CERTIFIED,
  UNCERTIFIED
} from '../testData/appliance.certification.status.data.js'
import * as data from '../testData/appliance.reCertification.data.js'
import { labelSeverity } from '../utils/allure.helpers.js'
import { reviewAndAcceptAppliance } from '../reviewFlows/appliance.review.flow.js'
import {
  startReview,
  submitApplication
} from '../reviewFlows/appliance.application.flow.js'
import { verifyOutcomeFor } from '../reviewFlows/appliance.application.decision.flow.js'
import { verifyPendingRecord } from '../reviewFlows/appliance.records.flow.js'
import {
  cancelCountryStatusChange,
  declineCountryStatusChange,
  openRecord,
  setCountryStatus,
  verifyCountryAnswerRequired,
  verifyCountryStatuses,
  verifyDatesFirstCertified,
  verifyListedOnlyUnder,
  verifyRecordState,
  verifyRestoreRefused
} from '../reviewFlows/appliance.certification.status.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'
import Record from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecordDetail.page.js'

const DATASET = 'reCertificationApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const changesIn = (step) =>
  data.RE_CERTIFICATION_CHANGES.filter((change) => change.step === step)

/**
 * EAFEA-376-E2E-015 - re-certification keeps the date integrity of Date first certified, and a
 * record with no Certified country is Hidden and cannot be restored until a country is certified.
 * England is Uncertified (its date unchanged) and Certified again (shown with a certified date), the
 * record turns Hidden when no country is Certified, and certifying any country makes it Live.
 * A run within one day cannot tell a new certified date from the old, so the date is checked as
 * today's and in a valid format. Tests share one application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-015 Re-certification dates and restore rules when no country is Certified (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const [appliance] = application.appliances

    let applicationReference
    let applicationReviewUrl
    let applianceName
    let recordUrl
    let recordName
    // The change last applied, which a cancelled or refused action must leave in place
    let current
    // The date each country showed when it was last certified, for the 'unchanged' checks
    const lastCertified = {}

    // Reopens the record page directly, so each test starts from the same place
    const reopenRecord = async () => {
      await browser.url(recordUrl)
      await Record.verifyPageLoaded(recordName)
    }

    // The record shows the statuses, dates and state of a change, and is listed only under that state
    const verifyRecord = async ({ expected, dates, recordState }) => {
      await verifyCountryStatuses(expected)
      await verifyRecordState(recordState)
      await verifyDatesFirstCertified(dates, lastCertified)
      await verifyListedOnlyUnder(appliance.modelName, recordState)
    }

    // Applies a change, checks its result, and remembers the date of a country just certified
    const applyChange = async (change) => {
      await reopenRecord()

      await setCountryStatus(recordName, change.country, change.status)

      // Read before verifyRecord, which leaves the record page for the records list
      const certifiedDate =
        change.status === CERTIFIED
          ? await Record.getCountryCertifiedDate(change.country)
          : undefined

      await verifyRecord(change)
      if (certifiedDate) {
        lastCertified[change.country] = certifiedDate
      }
      current = change
    }

    beforeEach(() => {
      allure.addFeature('Government - appliance record management')
      allure.addStory('EAFEA-376-E2E-015 Re-certification and restore rules')
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application carries one appliance to accept and the dashboard is available', async () => {
        expect(application.appliances).toHaveLength(1)
        expect(appliance.decision).toBe('accept')

        await Dashboard.open()
        await Dashboard.verifyPageLoaded()
      })

      it('Precondition: the manufacturer submits the application and HETAS starts the review', async () => {
        applicationReference = await submitApplication(application)

        const started = await startReview(applicationReference, application)
        applicationReviewUrl = started.applicationReviewUrl
        applianceName = started.applianceNames.get(appliance.modelName)
      })

      it('Precondition: HETAS accepts the appliance and submits it for government approval', async () => {
        await browser.url(applicationReviewUrl)
        await reviewAndAcceptAppliance({
          applicationReference,
          applianceName,
          submitted: appliance
        })

        await ApplicationReview.continueToNextStep()
        await verifyOutcomeFor([appliance], () => applianceName)
        await Outcome.submitForApproval()
        await Complete.verifyPageLoaded(applicationReference)
      })

      it('Precondition: the record is Pending government approval with every country Awaiting decision', async () => {
        await verifyPendingRecord({
          modelName: appliance.modelName,
          applianceName,
          applicationReference
        })

        recordName = await openRecord(appliance.modelName)
        recordUrl = await browser.getUrl()
      })

      it('Precondition: certifying England makes the record Live with only England Certified', async () => {
        await applyChange(data.LIVE_RECORD)

        expect(lastCertified.England).toBeDefined()
      })
    })

    describe('Step 2: uncertify England and certify it again', () => {
      labelSeverity('critical')

      it('Negative: cancelling the Uncertified decision keeps England Certified and the record Live', async () => {
        await reopenRecord()

        await cancelCountryStatusChange(recordName, 'England', UNCERTIFIED)

        await verifyRecord(current)
      })

      it('Negative: answering No to uncertifying England keeps it Certified and the record Live', async () => {
        await reopenRecord()

        await declineCountryStatusChange(recordName, 'England')

        await verifyRecord(current)
      })

      it('Negative: confirming without an answer is refused and nothing changes', async () => {
        await reopenRecord()

        await verifyCountryAnswerRequired(recordName, 'England')

        await verifyRecord(current)
      })

      for (const change of changesIn(2)) {
        it(`Setting England to ${change.status}: ${change.description}`, async () => {
          await applyChange(change)
        })
      }
    })

    describe('Step 3: the only Certified country is uncertified', () => {
      labelSeverity('critical')

      for (const change of changesIn(3)) {
        it(`Setting England to ${change.status}: ${change.description}`, async () => {
          await applyChange(change)
        })
      }

      it('Negative: answering No to certifying England again keeps it Uncertified and the record Hidden', async () => {
        await reopenRecord()

        await declineCountryStatusChange(recordName, 'England')

        await verifyRecord(current)
      })
    })

    describe('Step 4: restoring a Hidden record that has no Certified country', () => {
      labelSeverity('critical')

      it('Restore is unavailable while no country is Certified and the record stays Hidden', async () => {
        await verifyRestoreRefused(recordUrl, recordName)

        await verifyRecord(current)
      })

      it('Negative: cancelling a Certified decision for Scotland leaves the record Hidden', async () => {
        await reopenRecord()

        await cancelCountryStatusChange(recordName, 'Scotland', CERTIFIED)

        await verifyRecord(current)
      })

      it('Negative: confirming without an answer for Scotland is refused and the record stays Hidden', async () => {
        await reopenRecord()

        await verifyCountryAnswerRequired(recordName, 'Scotland')

        await verifyRecord(current)
      })

      for (const change of changesIn(4)) {
        it(`Setting ${change.country} to ${change.status}: ${change.description}`, async () => {
          await applyChange(change)
        })
      }
    })

    describe('Step 5: certify another country, then England', () => {
      labelSeverity('critical')

      for (const change of changesIn(5)) {
        it(`Setting ${change.country} to ${change.status}: ${change.description}`, async () => {
          await applyChange(change)
        })
      }
    })
  })
}
