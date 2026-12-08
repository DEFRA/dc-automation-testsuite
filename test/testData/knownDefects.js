/**
 * Open defects in the HETAS admin. A spec registers each one with knownDefect(), whose check
 * asserts the correct behaviour - so the entry stays until the defect is fixed and removed here.
 */
export const KNOWN_DEFECTS = {
  multifuelNotProvided: {
    id: 'KD-001',
    summary:
      'Check appliance details shows "Not provided" for the multifuel answer the manufacturer submitted'
  },
  permittedFuelsTypo: {
    id: 'KD-002',
    summary:
      'The error shown when the wood question on Check permitted fuels is unanswered contains a typo ("cerified")'
  },
  instructionManualNotice: {
    id: 'KD-003',
    summary:
      'The instruction manual review page does not show the notice "These details will be published to the public listing for <appliance>."'
  },
  reviewHomeBreadcrumb: {
    id: 'KD-004',
    summary:
      'The Home breadcrumb on the appliance review page links to /manage-certifications, which returns 404'
  },
  outcomeSingularWording: {
    id: 'KD-005',
    summary:
      'The finish-review page says "the following appliance is not considered suitable" when several appliances are listed'
  },
  completeApplicationsLink: {
    id: 'KD-006',
    summary:
      'The "Return to appliance applications" link on the review-complete page opens the review page of the finished application instead of the appliance applications list'
  },
  applianceRecordDetailsError: {
    id: 'KD-007',
    summary:
      'The Appliance details page of an appliance record (rejected, or accepted and amended or not) shows "Sorry, there is a problem with the service"'
  },
  applicationRecordDetailsError: {
    id: 'KD-008',
    summary:
      'The Application details page of an appliance record (rejected, or accepted and amended or not) shows "Sorry, there is a problem with the service"'
  },
  blockedReasonsAlwaysBoth: {
    id: 'KD-009',
    summary:
      'The Incomplete review page lists both requirements (documents Passed and listing Completed) even when one of them is already met'
  },
  partialReviewStillNotStarted: {
    id: 'KD-010',
    summary:
      'An appliance with some review tasks done still shows "Not started" on the application review page instead of "In progress"'
  },
  blockedMessageSingular: {
    id: 'KD-011',
    summary:
      'The "Review is not complete" page says "a final decision on the appliance" when several appliances are undecided'
  },
  modelNumberOptionalButRequired: {
    id: 'KD-012',
    summary:
      'Check appliance details labels the model number "(optional)" but its Change screen rejects an empty value with "Enter the model number"'
  },
  negativeNominalOutputAccepted: {
    id: 'KD-013',
    summary:
      'The nominal (thermal) output Change screen accepts a negative value such as -1 and saves it'
  },
  multifuelChangeNotSaved: {
    id: 'KD-014',
    summary:
      'Save changes on the multifuel Change screen stays on the screen and saves nothing, so the summary still shows "Not provided"'
  },
  applianceTypeNotPreselected: {
    id: 'KD-015',
    summary:
      "The appliance type Change screen does not preselect the appliance's current type"
  },
  variantDetailsPlural: {
    id: 'KD-016',
    summary:
      'The variant details limit error reads "(1 characters too many)" instead of "(1 character too many)"'
  },
  makeLiveError: {
    id: 'KD-017',
    summary:
      '"Make appliance live on public list" on a hidden appliance record opens /change-display-status showing "Sorry, there is a problem with the service"'
  },
  publicListingNotFound: {
    id: 'KD-018',
    summary:
      '"View public listing" on a live appliance record opens /appliance-list/{record id} in a new tab, which shows "Page not found" (404)'
  }
}
