/**
 * Devolved admin alternate path - action history page.
 * Reached from the appliance record detail page's "Action history" > View link.
 */
class DevolvedAdminAltActionHistoryPage {
  //
  // ===== SELECTORS =====
  //

  get pageHeading() {
    return $('h1')
  }

  // Scopes to the action history table via its (visually hidden) caption
  get table() {
    return $('//table[.//caption[normalize-space(text())="Action history"]]')
  }

  get returnToRecordLink() {
    return $('=Return to record')
  }

  // The table shows 10 rows a page
  get nextPageLink() {
    return $('.govuk-pagination__next a')
  }

  //
  // ===== HELPERS =====
  //

  // The action is the first cell of its row (a td scope="row" in the prototype, a plain td live)
  async getRow(action) {
    return this.table.$(`.//tr[td[1][normalize-space(.)="${action}"]]`)
  }

  //
  // ===== ACTIONS =====
  //

  async returnToRecord() {
    await this.returnToRecordLink.click()
  }

  // Actions in the order the table lists them
  async getActions() {
    // WDIO's element array overrides map() to return a promise, so it is copied to a plain array
    const rows = Array.from(await this.table.$$('.//tbody/tr'))
    return Promise.all(
      rows.map(async (row) => (await row.$('td').getText()).trim())
    )
  }

  // Every row on every page in table order, so repeated actions are all seen
  async getEntries() {
    const entries = []
    let hasNextPage = true
    while (hasNextPage) {
      entries.push(...(await this.getPageEntries()))
      hasNextPage = await this.nextPageLink.isExisting()
      if (hasNextPage) {
        await this.nextPageLink.click()
      }
    }
    return entries
  }

  async getPageEntries() {
    const rows = Array.from(await this.table.$$('.//tbody/tr'))
    return Promise.all(
      rows.map(async (row) => {
        const cells = Array.from(await row.$$('td'))
        const [action, completedBy, date] = await Promise.all(
          cells.slice(0, 3).map(async (cell) => (await cell.getText()).trim())
        )
        return { action, completedBy, date }
      })
    )
  }

  async getCompletedBy(action) {
    const row = await this.getRow(action)
    const cells = await row.$$('td')
    return (await cells[1].getText()).trim()
  }

  async getActionDate(action) {
    const row = await this.getRow(action)
    const cells = await row.$$('td')
    return (await cells[2].getText()).trim()
  }

  //
  // ===== ASSERTIONS =====
  //

  // Heading includes the appliance name, so this is parameterized rather than a fixed string
  async verifyPageLoaded(applianceName) {
    await expect(this.pageHeading).toHaveText(
      `Action history for ${applianceName}`
    )
  }

  async verifyActionListed(action) {
    await expect(await this.getRow(action)).toBeDisplayed()
  }

  async verifyActionNotListed(action) {
    await expect(await this.getRow(action)).not.toExist()
  }
}

export default new DevolvedAdminAltActionHistoryPage()
