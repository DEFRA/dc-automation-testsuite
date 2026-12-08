/**
 * Devolved admin alternate path - hide an appliance from the public list. Reached from the record
 * detail page's "Hide appliance from public list" button (/appliance-record/{id}/change-display-status).
 * "Yes" hides it; "No" leaves it listed.
 */
class DevolvedAdminAltChangeDisplayStatusPage {
  //
  // ===== SELECTORS =====
  //

  get pageHeading() {
    return $('h1')
  }

  get yesRadio() {
    return $('input[name="isVisibleToPublic"][value="false"]')
  }

  get noRadio() {
    return $('input[name="isVisibleToPublic"][value="true"]')
  }

  get confirmButton() {
    return $('button=Confirm')
  }

  get cancelLink() {
    return $('a=Cancel')
  }

  get errorLinks() {
    return $$('.govuk-error-summary__list a')
  }

  //
  // ===== ACTIONS =====
  //

  async answerYes() {
    await this.yesRadio.click()
  }

  async answerNo() {
    await this.noRadio.click()
  }

  async confirm() {
    await this.confirmButton.click()
  }

  async cancel() {
    await this.cancelLink.click()
  }

  //
  // ===== ASSERTIONS =====
  //

  async verifyHidePageLoaded(applianceName) {
    await expect(this.pageHeading).toHaveText(
      `Hide ${applianceName} from public list`
    )
    await expect($('main')).toHaveText(
      'This appliance is currently appearing on the public list.',
      { containing: true }
    )
  }

  async verifyErrorShown(message) {
    const links = Array.from(await this.errorLinks)
    const texts = await Promise.all(
      links.map(async (link) => (await link.getText()).trim())
    )
    expect(texts).toEqual([message])
  }
}

export default new DevolvedAdminAltChangeDisplayStatusPage()
