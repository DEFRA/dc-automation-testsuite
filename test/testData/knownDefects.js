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
  rejectedApplianceDetailsError: {
    id: 'KD-007',
    summary:
      'The Appliance details page of a rejected appliance record (rejected with or without a partial review) shows "Sorry, there is a problem with the service"'
  },
  rejectedApplicationDetailsError: {
    id: 'KD-008',
    summary:
      'The Application details page of a rejected appliance record (rejected with or without a partial review) shows "Sorry, there is a problem with the service"'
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
  }
}
