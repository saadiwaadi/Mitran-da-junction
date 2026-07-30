import { test, expect } from '@playwright/test'

test.describe('Multi-Group Governance E2E Flow', () => {
  test('creates a group, nominates a member, votes to approve, and changes governance mode', async ({ page }) => {
    // 1. Visit Login Screen
    await page.goto('/')
    await expect(page.locator('h1')).toContainText('Mitran da')

    // 2. Select 'Saad (admin)' and log in
    await page.selectOption('#member-select', { label: 'Saad (admin)' })
    await page.click('text=Login')

    // 3. Verify landing on Trips
    await expect(page).toHaveURL(/.*trips/)

    // 4. Click header dropdown to verify Group Switcher is present
    const groupSelect = page.locator('.group-switcher-select')
    await expect(groupSelect).toBeVisible()

    // 5. Navigate to Groups page
    await page.goto('/groups')
    await expect(page.locator('h2')).toContainText('CREATE NEW GROUP')

    // 6. Create a new Democracy Group
    const createGroupPanel = page.locator('.pixel-panel', { hasText: 'CREATE NEW GROUP' })
    await createGroupPanel.locator('input[placeholder="e.g. Lahore Backbenchers"]').fill('E2E Democracy Clan')
    await createGroupPanel.locator('select').first().selectOption('democracy')
    await createGroupPanel.locator('select').nth(1).selectOption('0.5')
    
    // Submit creation
    await createGroupPanel.locator('button', { hasText: 'Create Group' }).click()

    // 7. Verify creation and auto-activation
    await expect(groupSelect).toContainText('E2E DEMOCRACY CLAN')

    // 8. Nominate Ali (friend code 'ali')
    const invitePanel = page.locator('.pixel-panel', { hasText: 'INVITE MEMBER' })
    await invitePanel.locator('input[placeholder="e.g. ali"]').fill('ali')
    await invitePanel.locator('button', { hasText: 'Nominate Member (Vote)' }).click()

    // Verify confirmation message
    await expect(page.locator('.notification-message')).toContainText('Nomination petition raised!')

    // 9. Go to Petitions page
    await page.goto('/petitions')
    await page.click('button:has-text("Group Votes")')

    // Find the nomination item and click it
    await page.click('text=Nomination: Ali')

    // 10. Cast YES vote as Saad
    await expect(page.locator('h2')).toContainText('NOMINEE: Ali')
    await page.click('button:has-text("👍 YES")')
    await expect(page.locator('.notification-message')).toContainText('Vote recorded!')

    // Since Saad is the only member (1/1), the petition should resolve as APPROVED immediately
    await expect(page.locator('text=APPROVED')).toBeVisible()

    // 11. Go back to Groups page and verify Ali is listed in current members
    await page.goto('/groups')
    const membersPanel = page.locator('.pixel-panel', { hasText: 'ACTIVE: ' })
    await expect(membersPanel).toContainText('Ali')

    // 12. Create a governance change petition to change to Dictatorship
    const govSettingsPanel = page.locator('.pixel-panel', { hasText: 'GOVERNANCE SETTINGS' })
    await govSettingsPanel.locator('select').first().selectOption('dictatorship')
    await govSettingsPanel.locator('button', { hasText: 'Propose Gov Change (Vote)' }).click()
    await expect(page.locator('.notification-message')).toContainText('Governance change petition raised!')

    // 13. Go to Petitions -> Group Votes, click on the governance proposal
    await page.goto('/petitions')
    await page.click('button:has-text("Group Votes")')
    await page.click('text=Governance Change: to DICTATORSHIP')

    // Cast YES vote as Saad. Current members = Saad + Ali (2). Threshold is majority (2 required).
    await page.click('button:has-text("👍 YES")')
    await expect(page.locator('.notification-message')).toContainText('Vote recorded!')

    // Status should still be PENDING (needs 2 votes, Saad is 1)
    await expect(page.locator('text=PENDING')).toBeVisible()

    // 14. Log out and log in as Ali to cast the second vote
    await page.goto('/login')
    await page.selectOption('#member-select', { label: 'Ali' })
    await page.click('text=Login')

    // Select the new group
    await page.selectOption('.group-switcher-select', { label: 'E2E DEMOCRACY CLAN' })

    // Go to Petitions -> Group Votes, click governance proposal
    await page.goto('/petitions')
    await page.click('button:has-text("Group Votes")')
    await page.click('text=Governance Change: to DICTATORSHIP')

    // Cast YES vote as Ali
    await page.click('button:has-text("👍 YES")')

    // Status should now be APPROVED
    await expect(page.locator('text=APPROVED')).toBeVisible()

    // 15. Verify group is now Dictatorship
    await page.goto('/groups')
    await expect(page.locator('.pixel-panel', { hasText: 'ACTIVE: ' })).toContainText('GOVERNANCE: DICTATORSHIP')
  })
})
