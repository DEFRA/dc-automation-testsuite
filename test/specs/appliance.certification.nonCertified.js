import allure from '@wdio/allure-reporter'
import { loadApplianceApplications } from '../applicationSubmission/appliance.application.factory.js'
import * as data from '../testData/appliance.certification.status.data.js'
import { KNOWN_DEFECTS } from '../testData/knownDefects.js'
import { knownDefect } from '../utils/knownDefect.js'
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
  closePublicListing,
  declineCountryStatusChange,
  openPublicListing,
  openRecord,
  setCountryStatus,
  verifyCertifiedDates,
  verifyCountryAnswerRequired,
  verifyCountryStatuses,
  verifyListedOnlyUnder,
  verifyRecordState
} from '../reviewFlows/appliance.certification.status.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'
import Record from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecordDetail.page.js'

const DATASET = 'nonCertifiedApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const { UNCERTIFIED, CERTIFIED, ALL_AWAITING } = data
const [ENGLAND_DECISION, SCOTLAND_DECISION, WALES_DECISION] =
  data.NON_CERTIFIED_CHANGES

/**
 * EAFEA-376-E2E-014 - decisions that do not certify a country never make a record Live. On a
 * Pending record every country is Awaiting decision; Uncertified decisions on England and
 * Scotland leave the other countries Awaiting decision and turn the record Hidden (with no Hide or
 * Make live control and "Not certified" dates), and the first Certified decision on Wales makes it
 * Live with a public listing and its first certified date. Tests share one application and run in
 * order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-014 Non-certified decisions keep a record off the public list until a country is Certified (${application.id})`, function () {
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

    // Reopens the record page directly, so each test starts from the same place
    const reopenRecord = async () => {
      await browser.url(recordUrl)
      await Record.verifyPageLoaded(recordName)
    }

    // The record shows these statuses, state and dates, and is listed only under that state
    const verifyRecord = async ({ expected, recordState }) => {
      await verifyCountryStatuses(expected)
      await verifyRecordState(recordState)
      await verifyCertifiedDates(expected)
      await verifyListedOnlyUnder(appliance.modelName, recordState)
    }

    beforeEach(() => {
      allure.addFeature('Government - appliance record management')
      allure.addStory(
        'EAFEA-376-E2E-014 Non-certified decisions and public visibility'
      )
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
        await verifyRecord({ expected: ALL_AWAITING, recordState: 'pending' })
      })
    })

    describe('Step 2: an Uncertified decision for England', () => {
      labelSeverity('critical')

      it('Negative: cancelling the Uncertified decision leaves the record Pending', async () => {
        await reopenRecord()

        await cancelCountryStatusChange(
          recordName,
          ENGLAND_DECISION.country,
          UNCERTIFIED
        )

        await verifyRecord({ expected: ALL_AWAITING, recordState: 'pending' })
      })

      it('Negative: confirming without choosing a status is refused and the record stays Pending', async () => {
        await reopenRecord()

        await verifyCountryAnswerRequired(recordName, ENGLAND_DECISION.country)

        await verifyRecord({ expected: ALL_AWAITING, recordState: 'pending' })
      })

      it('Recording Uncertified for England updates only England and the record is Hidden, not Live', async () => {
        await reopenRecord()

        await setCountryStatus(
          recordName,
          ENGLAND_DECISION.country,
          ENGLAND_DECISION.status
        )

        await verifyRecord(ENGLAND_DECISION)
      })

      it('Negative: answering No to changing England keeps it Uncertified and the record Hidden', async () => {
        await reopenRecord()

        await declineCountryStatusChange(recordName, ENGLAND_DECISION.country)

        await verifyRecord(ENGLAND_DECISION)
      })
    })

    describe('Step 3: an Uncertified decision for Scotland', () => {
      labelSeverity('critical')

      it('Recording Uncertified for Scotland keeps England Uncertified and the record Hidden', async () => {
        await reopenRecord()

        await setCountryStatus(
          recordName,
          SCOTLAND_DECISION.country,
          SCOTLAND_DECISION.status
        )

        await verifyRecord(SCOTLAND_DECISION)
      })

      it('Negative: cancelling a Certified decision for Wales leaves the record Hidden', async () => {
        await reopenRecord()

        await cancelCountryStatusChange(
          recordName,
          WALES_DECISION.country,
          CERTIFIED
        )

        await verifyRecord(SCOTLAND_DECISION)
      })
    })

    describe('Step 4: a Certified decision for Wales', () => {
      labelSeverity('critical')

      it('Recording Certified for Wales makes the record Live, shows the first certified date and offers the public listing', async () => {
        await reopenRecord()

        await setCountryStatus(
          recordName,
          WALES_DECISION.country,
          WALES_DECISION.status
        )

        await verifyRecord(WALES_DECISION)
      })

      it('View public listing opens the listing in a new tab at the appliance record id and returns to the record', async () => {
        await reopenRecord()

        const recordHandle = await openPublicListing(recordUrl)
        await closePublicListing(recordHandle)

        await Record.verifyPageLoaded(recordName)
        await verifyRecordState('live')
      })

      // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
      knownDefect(KNOWN_DEFECTS.publicListingNotFound, async () => {
        await reopenRecord()

        const recordHandle = await openPublicListing(recordUrl)
        try {
          expect(await $('body').getText()).toContain(recordName)
        } finally {
          await closePublicListing(recordHandle)
        }
      })

      it('Negative: cancelling an Uncertified decision for Wales keeps it Certified and the record Live', async () => {
        await reopenRecord()

        await cancelCountryStatusChange(
          recordName,
          WALES_DECISION.country,
          UNCERTIFIED
        )

        await verifyRecord(WALES_DECISION)
      })

      it('Negative: answering No to changing Wales keeps it Certified and the record Live', async () => {
        await reopenRecord()

        await declineCountryStatusChange(recordName, WALES_DECISION.country)

        await verifyRecord(WALES_DECISION)
      })
    })
  })
}
