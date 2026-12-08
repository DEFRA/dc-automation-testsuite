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
  declineHide,
  hideAppliance,
  openPublicListing,
  openRecord,
  readHistory,
  setCountryStatus,
  verifyCountryAnswerRequired,
  verifyCountryStatuses,
  verifyHideAnswerRequired,
  verifyHistory,
  verifyListedOnlyUnder,
  verifyNotPubliclyListed,
  verifyPublicListing,
  verifyRecordState,
  verifyRestoreRefused
} from '../reviewFlows/appliance.certification.status.flow.js'
import Dashboard from '../page-objects/hetasAdmin/hetas.admin.dashboard.page.js'
import ApplicationReview from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceApplication.page.js'
import Outcome from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceOutcome.page.js'
import Complete from '../page-objects/hetasAdmin/hetas.admin.reviewApplianceComplete.page.js'
import Record from '../page-objects/devolvedAdminAlternatePath/devolved.admin.alt.applianceRecordDetail.page.js'

const DATASET = 'countryStatusApplication.json'
// WDIO reads a test's timeout before it runs, so it has to be set on the suite
const SUITE_TIMEOUT = 900000

const { COUNTRIES, CERTIFIED, UNCERTIFIED } = data

const certifiedIn = (expected) =>
  COUNTRIES.filter((country) => expected[country] === CERTIFIED)
const notCertifiedIn = (expected) =>
  COUNTRIES.filter((country) => expected[country] !== CERTIFIED)

/**
 * EAFEA-376-E2E-010 - after approval a certified appliance's country statuses are managed on its
 * record (EAFEA-736): countries are certified and uncertified, the appliance is hidden from the
 * public list, and every action is recorded in its history. Restoring a hidden appliance is
 * covered by a known defect (KD-017). A record is Live while
 * a country is Certified and it has not been hidden by hand; with no Certified country but one
 * Uncertified it is Hidden, with no control to change that; with every country Awaiting decision
 * it is Pending. The first appliance takes the full journey, the second is left Pending
 * throughout, the third is never hidden by hand, and the fourth is hidden by hand. Tests share one
 * application and run in order.
 */
const applications = loadApplianceApplications(DATASET)

for (const application of applications) {
  describe(`EAFEA-376-E2E-010 Manage country statuses and public visibility after approval (${application.id})`, function () {
    this.timeout(SUITE_TIMEOUT)

    // A fresh browser per scenario: one long session can hang on a later scenario's form submission
    before(async () => {
      await browser.reloadSession()
    })

    const { appliances } = application
    const roleOf = (role) =>
      appliances.find((appliance) => appliance.role === role)
    const journey = roleOf('status-journey')
    const untouched = roleOf('status-untouched')
    const single = roleOf('status-single-country')
    const manualHide = roleOf('status-manual-hide')

    let applicationReference
    let applicationReviewUrl
    let names = new Map()
    // Each appliance's record page, its displayed name and, once live, its public listing
    const records = new Map()

    const nameOf = (appliance) => names.get(appliance.modelName)
    const openApplicationReview = () => browser.url(applicationReviewUrl)

    const reopenRecord = async (appliance) => {
      const { url, name } = records.get(appliance)
      await browser.url(url)
      await Record.verifyPageLoaded(name)
      return name
    }

    const openRecordOnce = async (appliance) => {
      const name = await openRecord(appliance.modelName)
      records.set(appliance, { name, url: await browser.getUrl() })
      return name
    }

    // Public site checks run only when the public listing is working (VERIFY_PUBLIC_LISTING)
    const verifyPublic = async (appliance, expected) => {
      if (!data.PUBLIC_LISTING_ENABLED) {
        return
      }
      await verifyPublicListing({
        recordUrl: records.get(appliance).url,
        publicUrl: records.get(appliance).publicUrl,
        name: records.get(appliance).name,
        certified: certifiedIn(expected),
        notCertified: notCertifiedIn(expected)
      })
    }

    const verifyHidden = async (appliance) => {
      if (!data.PUBLIC_LISTING_ENABLED) {
        return
      }
      await verifyNotPubliclyListed({
        recordUrl: records.get(appliance).url,
        publicUrl: records.get(appliance).publicUrl,
        name: records.get(appliance).name
      })
    }

    beforeEach(() => {
      allure.addFeature('Government - appliance record management')
      allure.addStory(
        'EAFEA-376-E2E-010 Country statuses and public visibility'
      )
    })

    describe('Step 1: preconditions', () => {
      labelSeverity('critical')

      it('Precondition: the application carries four appliances and the dashboard is available', async () => {
        expect(appliances).toHaveLength(4)
        for (const appliance of [journey, untouched, single, manualHide]) {
          expect(appliance).toBeDefined()
        }

        await Dashboard.open()
        await Dashboard.verifyPageLoaded()
      })

      it('Precondition: the manufacturer submits the application and HETAS starts the review', async () => {
        applicationReference = await submitApplication(application)

        const started = await startReview(applicationReference, application)
        applicationReviewUrl = started.applicationReviewUrl
        names = started.applianceNames
      })

      for (const appliance of appliances) {
        it(`Precondition: HETAS reviews and accepts the ${appliance.role} appliance`, async () => {
          await openApplicationReview()

          await reviewAndAcceptAppliance({
            applicationReference,
            applianceName: nameOf(appliance),
            submitted: appliance
          })
        })
      }

      it('Precondition: HETAS submits the accepted application for government approval', async () => {
        await openApplicationReview()
        await ApplicationReview.continueToNextStep()

        await verifyOutcomeFor(appliances, nameOf)
        await Outcome.submitForApproval()
        await Complete.verifyPageLoaded(applicationReference)
      })

      for (const appliance of appliances) {
        it(`Precondition: the ${appliance.role} appliance has one Pending record with every country Awaiting decision`, async () => {
          await verifyPendingRecord({
            modelName: appliance.modelName,
            applianceName: nameOf(appliance),
            applicationReference
          })
        })
      }
    })

    describe('Step 2: open the Pending record and certify one country', () => {
      labelSeverity('critical')

      it('The Pending record has no public listing, offers neither Hide nor Make live, and is listed only as Pending', async () => {
        await openRecordOnce(journey)

        await verifyCountryStatuses(data.ALL_AWAITING)
        await verifyRecordState('pending')
        await verifyListedOnlyUnder(journey.modelName, 'pending')
      })

      for (const country of data.COUNTRIES) {
        it(`Negative: cancelling the ${country} status page leaves the record Pending`, async () => {
          const name = await reopenRecord(journey)

          await cancelCountryStatusChange(name, country, CERTIFIED)

          await verifyCountryStatuses(data.ALL_AWAITING)
          await verifyRecordState('pending')
        })
      }

      it('Negative: confirming a status page without choosing an answer is refused', async () => {
        const name = await reopenRecord(journey)

        await verifyCountryAnswerRequired(name, data.FIRST_CERTIFIED_COUNTRY)

        await verifyCountryStatuses(data.ALL_AWAITING)
        await verifyRecordState('pending')
      })

      it(`Certifying ${data.FIRST_CERTIFIED_COUNTRY} makes the record Live with a public listing and leaves the other countries Awaiting decision`, async () => {
        const name = await reopenRecord(journey)

        await setCountryStatus(name, data.FIRST_CERTIFIED_COUNTRY, CERTIFIED)

        const expected = {
          ...data.ALL_AWAITING,
          [data.FIRST_CERTIFIED_COUNTRY]: CERTIFIED
        }
        await verifyCountryStatuses(expected)
        await verifyRecordState('live')
        records.get(journey).publicUrl = await Record.getPublicListingUrl()
        await verifyPublic(journey, expected)
      })

      it('The records list shows the Live appliance once, only under Live', async () => {
        await verifyListedOnlyUnder(journey.modelName, 'live')
      })

      it('View public listing opens the listing in a new tab at the appliance record id and returns to the record', async () => {
        const name = await reopenRecord(journey)
        const { url, publicUrl } = records.get(journey)

        const recordHandle = await openPublicListing(url)
        expect(await browser.getUrl()).toBe(publicUrl)
        await closePublicListing(recordHandle)

        await Record.verifyPageLoaded(name)
        await verifyRecordState('live')
      })

      // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
      knownDefect(KNOWN_DEFECTS.publicListingNotFound, async () => {
        const name = await reopenRecord(journey)

        const recordHandle = await openPublicListing(records.get(journey).url)
        try {
          expect(await $('body').getText()).toContain(name)
        } finally {
          await closePublicListing(recordHandle)
        }
      })

      it('The second appliance is unaffected and stays Pending', async () => {
        await openRecordOnce(untouched)

        await verifyCountryStatuses(data.ALL_AWAITING)
        await verifyRecordState('pending')
      })
    })

    describe('Step 3: certify and uncertify additional countries', () => {
      labelSeverity('critical')

      for (const {
        country,
        status,
        description,
        expected
      } of data.JOURNEY_CHANGES) {
        it(`Setting ${country} to ${status} (${description}) updates only that country and keeps the record Live`, async () => {
          const name = await reopenRecord(journey)

          await setCountryStatus(name, country, status)

          await verifyCountryStatuses(expected)
          await verifyRecordState('live')
          await verifyPublic(journey, expected)
        })
      }

      it('Negative: cancelling an uncertify of a certified country keeps it Certified and the record Live', async () => {
        const name = await reopenRecord(journey)
        const { expected } = data.JOURNEY_CHANGES.at(-1)

        await cancelCountryStatusChange(
          name,
          data.FIRST_CERTIFIED_COUNTRY,
          UNCERTIFIED
        )

        await verifyCountryStatuses(expected)
        await verifyRecordState('live')
      })

      it('Negative: cancelling a certify of an uncertified country keeps it Uncertified', async () => {
        const name = await reopenRecord(journey)
        const { expected } = data.JOURNEY_CHANGES.at(-1)

        await cancelCountryStatusChange(name, 'Wales', CERTIFIED)

        await verifyCountryStatuses(expected)
      })

      for (const country of ['England', 'Wales']) {
        it(`Negative: answering No to changing the status of ${country} keeps it as it was and the record Live`, async () => {
          const name = await reopenRecord(journey)
          const { expected } = data.JOURNEY_CHANGES.at(-1)

          await declineCountryStatusChange(name, country)

          await verifyCountryStatuses(expected)
          await verifyRecordState('live')
        })
      }

      it('Negative: confirming the change page of a decided country without an answer is refused', async () => {
        const name = await reopenRecord(journey)
        const { expected } = data.JOURNEY_CHANGES.at(-1)

        await verifyCountryAnswerRequired(name, 'England')

        await verifyCountryStatuses(expected)
        await verifyRecordState('live')
      })
    })

    describe('Step 3: a record with no certified country is Hidden, not Pending, and has no control', () => {
      labelSeverity('critical')

      it('Setup: the third appliance is Pending with every country Awaiting decision', async () => {
        await openRecordOnce(single)

        await verifyCountryStatuses(data.ALL_AWAITING)
        await verifyRecordState('pending')
      })

      for (const {
        country,
        status,
        description,
        expected,
        recordState,
        restoreRefused
      } of data.SINGLE_COUNTRY_CHANGES) {
        it(`Setting ${country} to ${status}: ${description}`, async () => {
          const name = await reopenRecord(single)

          await setCountryStatus(name, country, status)

          await verifyCountryStatuses(expected)
          await verifyRecordState(recordState)
          await verifyListedOnlyUnder(
            single.modelName,
            recordState === 'live' ? 'live' : 'hidden'
          )
          if (restoreRefused) {
            await verifyRestoreRefused(records.get(single).url, name)
          }
        })
      }
    })

    describe('Step 4: hide the appliance', () => {
      labelSeverity('critical')

      for (const [description, byCancelling] of [
        ['cancelling Hide', true],
        ['answering No to Hide', false]
      ]) {
        it(`Negative: ${description} leaves the appliance Live`, async () => {
          const name = await reopenRecord(journey)
          const { expected } = data.JOURNEY_CHANGES.at(-1)

          await declineHide(name, { byCancelling })

          await verifyCountryStatuses(expected)
        })
      }

      it('Negative: confirming Hide without an answer is refused and the appliance stays Live', async () => {
        const name = await reopenRecord(journey)

        await verifyHideAnswerRequired(name)
      })

      it('Hiding removes the appliance from the public list and keeps every country status', async () => {
        const name = await reopenRecord(journey)
        const { expected } = data.JOURNEY_CHANGES.at(-1)

        await hideAppliance(name)

        await verifyCountryStatuses(expected)
        await verifyHidden(journey)
        await verifyListedOnlyUnder(journey.modelName, 'hidden')
      })

      for (const { country, status, expected } of data.HIDDEN_CHANGES) {
        it(`While hidden, setting ${country} to ${status} keeps the record hidden and off the public list`, async () => {
          const name = await reopenRecord(journey)

          await setCountryStatus(name, country, status)

          await verifyCountryStatuses(expected)
          await verifyRecordState('hidden')
          await verifyHidden(journey)
        })
      }
    })

    describe('Step 5: restore a hidden appliance', () => {
      labelSeverity('critical')

      it('Setup: certifying a country takes the fourth appliance Live and it is hidden by hand', async () => {
        await openRecordOnce(manualHide)
        const { name } = records.get(manualHide)

        await setCountryStatus(name, data.FIRST_CERTIFIED_COUNTRY, CERTIFIED)
        await verifyRecordState('live')
        await hideAppliance(name)
      })

      for (const {
        country,
        status,
        description,
        expected,
        recordState
      } of data.MANUAL_HIDE_CHANGES) {
        it(`Setting ${country} to ${status} on the hidden-by-hand appliance: ${description}`, async () => {
          const name = await reopenRecord(manualHide)

          await setCountryStatus(name, country, status)

          await verifyCountryStatuses(expected)
          await verifyRecordState(recordState)
          await verifyListedOnlyUnder(
            manualHide.modelName,
            recordState === 'live' ? 'live' : 'hidden'
          )
        })
      }

      // Registered here, not in a nested suite: Mocha runs nested suites after a suite's own tests
      knownDefect(KNOWN_DEFECTS.makeLiveError, async () => {
        await reopenRecord(journey)

        await Record.verifyMakeLiveOffered(true)
        await Record.makeLive()

        await expect($('main')).not.toHaveText(
          'Sorry, there is a problem with the service',
          { containing: true }
        )
      })
    })

    describe('Step 6: review the action history', () => {
      labelSeverity('critical')

      it('The first appliance history shows its actions in order and none for the cancelled changes', async () => {
        const name = await reopenRecord(journey)

        verifyHistory(await readHistory(name), data.JOURNEY_HISTORY)
      })

      it('The third appliance history shows its country actions in order', async () => {
        const name = await reopenRecord(single)

        verifyHistory(await readHistory(name), data.SINGLE_COUNTRY_HISTORY)
      })

      it('The fourth appliance history shows it certified, hidden by hand, changed and made Live again', async () => {
        const name = await reopenRecord(manualHide)

        verifyHistory(await readHistory(name), data.MANUAL_HIDE_HISTORY)
      })

      it('The second appliance history holds only acceptance and submission and it is still Pending', async () => {
        await reopenRecord(untouched)

        await verifyCountryStatuses(data.ALL_AWAITING)
        await verifyRecordState('pending')
        await verifyPendingRecord({
          modelName: untouched.modelName,
          applianceName: nameOf(untouched),
          applicationReference
        })
        await verifyListedOnlyUnder(untouched.modelName, 'pending')
      })
    })
  })
}
