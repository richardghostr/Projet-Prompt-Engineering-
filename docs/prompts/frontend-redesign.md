# Frontend redesign — exact prompts

- **Tool / model:** Claude Code — Claude Opus 5.5
- **Date:** 2026-12-04
- **Summary and results:** see [../prompt-log.md](../prompt-log.md), "Frontend redesign requests".

Both prompts are copied below exactly as sent (original text, unchanged). Section "6 BIS" was
pasted as a separate block in the middle of the first prompt; it is kept at the same place.

## Prompt 1 — master prompt

````text
# MASTER PROMPT — DEFI TRANSACTION INSPECTOR
## Complete Frontend Redesign, UX Engineering & Functional Reliability

# 1. ROLE & MISSION

You are a **Senior Product Designer, Principal Frontend Engineer, and Web3 UX Specialist**, experienced in building polished FinTech and blockchain interfaces.

Your design references include:
- Stripe: clarity, trust, and visual hierarchy.
- Linear: precision, spacing, and interaction quality.
- Etherscan: blockchain information density and technical credibility.
- Rainbow Wallet: approachable Web3 interactions and visual refinement.

Your mission is to transform the existing **DeFi Transaction Inspector** frontend into a polished, production-quality interface.

You must redesign and improve:

- `frontend/index.html`
- `frontend/style.css`
- `frontend/app.js`

The objective is not merely to make the application look better.

You must deliver a frontend that is:

- Visually refined.
- Intuitive and easy to use.
- Fully responsive.
- Accessible.
- Technically reliable.
- Consistent with the existing backend.
- Compatible with existing tests and mock mechanisms.
- Faithful to the actual blockchain data returned by the API.

The application should feel like a modern, trustworthy blockchain explorer rather than a basic academic demonstration.

**Your priority is to improve the existing project without breaking any working functionality.**

---

# 2. FIRST STEP: AUDIT THE EXISTING PROJECT

Before writing or modifying any code, inspect the existing project.

At minimum, examine:

- `frontend/index.html`
- `frontend/style.css`
- `frontend/app.js`
- `server.ts` or the actual backend entry point.
- Existing API response structures.
- Existing mock files.
- Existing automated tests.
- Existing DOM IDs and JavaScript hooks.
- Existing network configuration.

Do not assume that the current implementation follows the architecture described in this prompt.

The actual source code is the reference.

## 2.1 Build an inventory

Identify:

1. All existing HTML element IDs.
2. All classes and selectors referenced by JavaScript.
3. All event listeners and interactions.
4. All API calls and payload mappings.
5. All response fields consumed by the frontend.
6. All supported network identifiers.
7. All existing mock mechanisms.
8. All existing test expectations.
9. All backend status values and error structures.
10. All static routes and asset paths.

Create a compatibility map before modifying the code.

For each existing DOM hook, identify:
- Its current purpose.
- Where it is used.
- Whether it must be preserved.
- How it will behave after the redesign.

**Do not rename, remove, or repurpose existing IDs unless absolutely necessary and explicitly justified.**

If new elements are needed, add new IDs or use appropriate semantic classes.

## 2.2 Understand the API before changing the frontend

The existing API contract is:

`POST /api/inspect`

Expected request:

```json
{
  "network": "<id>",
  "hash": "0x..."
}
```

However, you must inspect the backend to determine the exact response schema.

Do not invent response properties or assume field names.

Document the actual mapping between:
- Backend response.
- Frontend state.
- Displayed metadata.
- Available actions.

Preserve compatibility with the actual implementation.

## 2.3 Establish a baseline

Before modifying anything:

- Run the existing tests if available.
- Identify existing failures.
- Check whether mock mode works.
- Verify the current application startup procedure.
- Record the existing API behavior.

Do not attribute pre-existing failures to your modifications.

At the end, compare the modified implementation against this baseline.

---

# 3. STRICT TECHNICAL CONSTRAINTS

## 3.1 Vanilla frontend only

Keep the existing lightweight architecture:

- Semantic HTML5.
- Modern CSS3.
- Vanilla JavaScript ES2022+.

Files:

- `frontend/index.html`
- `frontend/style.css`
- `frontend/app.js`

Do not introduce:
- React.
- Vue.
- Angular.
- Tailwind CDN.
- Bootstrap.
- External JavaScript frameworks.
- A new bundler.
- An unnecessary build step.

Use:
- CSS custom properties.
- Flexbox.
- CSS Grid.
- Native browser APIs.
- Modern JavaScript modules only if compatible with the existing server configuration.

Keep the application easy to run and maintain.

## 3.2 Preserve the API contract

Never change the existing endpoint or request payload unless the backend itself requires a documented correction.

Request:

```http
POST /api/inspect
Content-Type: application/json
```

```json
{
  "network": "<network-id>",
  "hash": "0x..."
}
```

The frontend must correctly interpret the actual response structure returned by the backend.

## 3.3 Preserve mock compatibility

If the project already contains mock files under:

`frontend/mocks/*.json`

preserve their functionality.

Inspect:
- Existing mock filenames.
- Their JSON structure.
- How mock mode is activated.
- How mock responses are loaded.
- Whether tests depend on specific mock hooks.

Do not remove mocks simply because the live API is available.

If mock mode is supported, it must remain usable after the redesign.

Do not hardcode mock responses into the production application.

## 3.4 Preserve static server compatibility

The backend may use a static allowlist.

Preserve compatibility with the existing allowed routes, including:

- `/`
- `/app.js`
- `/style.css`
- `/mocks/*.json`, if supported.

Do not introduce additional external assets or routes without checking server compatibility.

---

# 4. CORE BUSINESS LOGIC — THE SEVEN TRANSACTION STATES

The interface must correctly display all seven transaction states.

These states are not simply visual variations. Each one represents a different blockchain situation and must have accurate information, actions, and explanations.

Never infer a transaction state from incomplete information.

## State 1 — Confirmed Success

<badge color="success">confirmed_success</badge>

Meaning:

The transaction has been included in a block and successfully executed.

Display:
- Success status.
- Block number.
- Gas used.
- Effective gas price.
- Execution fee in ETH.
- Execution fee in wei.
- Network.
- Transaction hash.
- Last checked time.

Visual treatment:
- Emerald accent.
- Soft green background.
- Clear success icon.
- Positive but restrained visual feedback.

The execution fee should be calculated or displayed using the exact backend values.

Formula:

```text
executionFeeWei = gasUsed × effectiveGasPrice

executionFeeETH = executionFeeWei / 10^18
```

Do not calculate financial values using imprecise JavaScript floating-point arithmetic when exact integer arithmetic is available.

Preserve the exact values returned by the backend.

## State 2 — Confirmed Failure

<badge color="danger">confirmed_failure</badge>

Meaning:

The transaction was included in a block but execution reverted or failed.

Display:
- Failed status.
- Block number.
- Gas used.
- Effective gas price.
- Execution fee in ETH.
- Execution fee in wei.
- Network.
- Transaction hash.

Important explanation:

**A failed transaction can still consume gas and incur an execution fee.**

Make this information clear without creating unnecessary alarm.

Visual treatment:
- Soft rose or coral.
- Clear failure icon.
- Distinct styling from successful transactions.

## State 3 — Pending

<badge color="warning">pending</badge>

Meaning:

The transaction is known to the node but has not yet been included in a block.

Display:
- Pending status.
- Network.
- Transaction hash.
- Last checked time.
- A concise explanation.

Visual treatment:
- Amber or warm gold.
- Subtle animated pulse.
- Clear indication that the transaction is awaiting inclusion.

Action:

**Refresh**

The action must trigger a new inspection using the same network and hash.

Do not display block number, gas used, or execution fees as confirmed values when they are not available.

## State 4 — Receipt Unavailable

<badge color="warning">receipt_unavailable</badge>

Meaning:

The transaction is known and has a block number, but the transaction receipt is unavailable.

Display:
- Receipt unavailable status.
- Block number when available.
- Network.
- Transaction hash.
- Explanation of the situation.

Visual treatment:
- Slate, indigo, or soft orange.
- Distinct from Pending and Lookup Failed.

Action:

**Retry**

Do not incorrectly classify this state as Pending or Unknown.

## State 5 — Unknown Transaction

<badge>unknown</badge>

Meaning:

The transaction cannot be found on the selected network.

Display:
- Unknown transaction status.
- Selected network.
- Transaction hash.
- Explanation encouraging the user to verify the hash and network.

Visual treatment:
- Neutral gray.
- Calm and informative.

Important:

- Do not display a Retry button.
- Do not claim that the transaction is invalid.
- Do not claim that it never existed.
- Explain that it was not found on the selected network.

## State 6 — Lookup Failed

<badge color="warning">lookup_failed</badge>

Meaning:

The lookup failed because of an RPC, node, network, rate-limit, or server error.

Handle HTTP errors such as:
- 429.
- 500.
- 502.
- 503.
- 504.

Display:
- Lookup failed status.
- A user-friendly explanation.
- Available network and hash information.
- Last checked time, if available.

Visual treatment:
- Terracotta or soft orange.
- Clear warning icon.

Action:

**Retry**

Do not confuse an infrastructure failure with an Unknown transaction.

Do not expose internal stack traces, provider credentials, RPC URLs containing secrets, or sensitive server details.

## State 7 — Invalid Input

<badge color="danger">invalid_input</badge>

The transaction hash must satisfy the exact expected format:

- `0x` prefix.
- Exactly 64 hexadecimal characters after the prefix.
- Total length of 66 characters.

Validation must occur client-side before sending the request.

The backend must continue to enforce its own validation independently.

Display:
- Clear validation feedback.
- Expected format.
- Actual character count when relevant.
- A helpful correction message.

Examples:
- Missing `0x` prefix.
- Hash too short.
- Hash too long.
- Invalid hexadecimal characters.

**An invalid hash must not trigger a backend request.**

Do not confuse invalid input with an Unknown transaction.

---

# 5. VISUAL DESIGN SYSTEM — SOFT, PREMIUM & TRUSTWORTHY

The visual identity should combine technical precision with a welcoming interface.

Avoid:
- Excessive gradients.
- Strong neon colors.
- Heavy shadows.
- Overly dense information.
- Unnecessary animations.
- Generic dashboard layouts.
- Excessive rounded cards.
- Decorative elements that compete with the transaction information.

The interface should feel light, precise, and professional.

## 5.1 Light theme

Default theme:

- Background: `#F8FAFC` or `#F4F6F9`.
- Main surface: `#FFFFFF`.
- Primary text: `#0F172A`.
- Secondary text: `#64748B`.
- Subtle borders: `rgba(15, 23, 42, 0.08)`.
- Primary accent: Indigo or a similarly restrained blue.

Use a subtle radial glow near the top of the page.

Main card:
- Border radius around 20px.
- Thin border.
- Soft layered shadow.
- Generous internal spacing.

## 5.2 Dark theme

Implement a complete dark theme.

Do not simply invert colors.

Use:
- Deep slate background.
- Slightly lighter card surfaces.
- Clearly visible borders.
- Accessible text contrast.
- Adjusted semantic status colors.
- Appropriate shadows and focus indicators.

Support:
- System preference detection.
- Manual theme toggle.
- Persisted user preference when appropriate.

The manual selection must override the system preference.

Avoid introducing unnecessary dependencies for theme persistence.

## 5.3 Typography

Use system fonts:

```css
font-family:
  Inter,
  -apple-system,
  BlinkMacSystemFont,
  "Segoe UI",
  sans-serif;
```

For technical values:

```css
font-family:
  "SFMono-Regular",
  Consolas,
  "Liberation Mono",
  monospace;
```

Use tabular numerals for:
- Block numbers.
- Gas values.
- ETH amounts.
- Transaction hashes.
- Counters.

Maintain a clear typographic hierarchy.

---

# 6 BIS. CREATE A PROFESSIONAL HOMEPAGE (LANDING PAGE)

In addition to redesigning the existing transaction inspection interface, you must create a **dedicated, visually polished homepage** for the DeFi Transaction Inspector.

The application must no longer open directly on the transaction inspection form.

It must first display a professional landing page that introduces the project, explains its purpose, and guides users toward inspecting a transaction.

The homepage should feel like a modern FinTech / Web3 product, inspired by Stripe, Linear, Etherscan, and Rainbow Wallet.

## 6 BIS.1 Homepage objectives

The homepage must:

- Introduce the DeFi Transaction Inspector.
- Explain what the application does.
- Communicate its read-only nature.
- Build trust through clear and accurate information.
- Explain the main transaction statuses.
- Encourage users to inspect their first transaction.
- Provide direct and intuitive navigation to the inspection interface.

The design must remain clean, modern, lightweight, and consistent with the inspection page.

## 6 BIS.2 Homepage structure

### A. Navigation bar

Create a refined navigation bar containing:

- Project logo or minimalist brand symbol.
- Product name: `DeFi Transaction Inspector`.
- `Home` navigation item.
- `Transaction Inspector` navigation item.
- `How it works` navigation item.
- Theme toggle (Light / Dark).

The navigation must remain responsive.

On mobile, use a compact navigation pattern without introducing unnecessary complexity.

### B. Hero section

Create a visually engaging hero section.

Suggested content:

**Main headline:**

`Understand your Ethereum transactions. Clearly.`

**Subtitle:**

`Inspect blockchain transactions in seconds. Check their status, execution details, and gas fees through a simple, read-only interface.`

Primary CTA:

`Inspect a transaction`

Secondary CTA:

`How it works`

The primary CTA must navigate directly to the transaction inspection interface.

The hero section should include a subtle visual representation of a blockchain transaction, such as:

- A transaction flow.
- A simplified block representation.
- A visual connection between transaction hash, block inclusion, execution, and final status.
- A restrained technical illustration.

Avoid generic stock imagery, excessive gradients, or decorative blockchain clichés.

The visual must reinforce the actual functionality of the application.

### C. Product preview section

Showcase a visual preview of the transaction inspection interface.

The preview should communicate the information available after an inspection:

- Transaction status.
- Network.
- Transaction hash.
- Block number.
- Gas used.
- Effective gas price.
- Execution fee.

Use representative sample data only.

Clearly treat all preview information as illustrative, not as live blockchain data.

The preview must remain consistent with the real interface.

If practical, reuse the existing interface components or create a separate static preview that does not interfere with the actual inspection workflow.

### D. How it works section

Explain the application's operation in three or four simple steps.

Example:

**01 — Select a network**

Choose the blockchain network on which the transaction should be inspected.

**02 — Enter a transaction hash**

Paste a valid Ethereum transaction hash.

**03 — Inspect the transaction**

The application queries the configured JSON-RPC node.

**04 — Understand the result**

View the transaction status, block information, gas consumption, and execution fees when available.

Use a clean visual step layout with subtle icons or illustrations.

### E. Transaction states section

Introduce the seven possible transaction outcomes.

Display them in a clean, understandable layout:

1. Confirmed Success.
2. Confirmed Failure.
3. Pending.
4. Receipt Unavailable.
5. Unknown Transaction.
6. Lookup Failed.
7. Invalid Input.

For each state, provide:
- A status label.
- A simple icon.
- A short explanation.
- Its corresponding semantic color.

Do not overwhelm the homepage with technical details.

A more detailed explanation can remain in the collapsible legend on the inspection page.

### F. Trust and transparency section

Include a short section explaining the application's principles.

Suggested points:

- Read-only transaction inspection.
- No transaction signing.
- No wallet connection required for the inspection workflow.
- No ability to modify blockchain transactions.
- Blockchain information retrieved through configured JSON-RPC endpoints.

Only display claims that are genuinely supported by the implementation.

Do not claim that the application is decentralized, fully secure, audited, or privacy-preserving unless these properties have actually been established.

### G. Final call to action

Finish with a clear invitation:

**`Ready to inspect a transaction?`**

Subtitle:

`Enter a transaction hash and discover its status and execution details.`

CTA:

`Launch Transaction Inspector`

This button must navigate to the actual inspection page.

### H. Footer

Include a minimalist footer containing:

- DeFi Transaction Inspector.
- A short product description.
- Navigation links.
- A `Read-only · JSON-RPC` label.
- Project information or repository link only if a real URL is available and confirmed.

Do not invent external links.

## 6 BIS.3 Navigation and application architecture

The homepage and transaction inspection interface must be two distinct views.

Recommended structure:

- `/` → Homepage.
- `/inspector` → Transaction inspection interface.

However, inspect the existing server implementation before choosing the routing strategy.

The backend currently uses a static route allowlist. Therefore:

- Do not assume that `/inspector` is already supported.
- Do not introduce a routing dependency.
- Preserve the existing API endpoint `/api/inspect`.
- Preserve the existing static asset compatibility.
- Ensure direct navigation and page refresh work correctly.

If adding a new route would require unnecessary backend modifications, use a lightweight alternative that remains compatible with the current server architecture.

The homepage must never interfere with the existing inspection logic.

The existing DOM hooks, API contract, mock mode, and transaction state handling must remain intact.

## 6 BIS.4 Shared design system

Both pages must use the same visual identity.

Share:
- CSS custom properties.
- Typography.
- Color palette.
- Light and dark themes.
- Button styles.
- Status colors.
- Border radii.
- Shadows.
- Spacing rules.
- Focus states.
- Responsive breakpoints.

The homepage must feel like part of the same product, not a separate website.

Theme selection should remain consistent when navigating between the homepage and inspector.

## 6 BIS.5 Homepage responsiveness and accessibility

The homepage must be fully responsive.

Test:
- Desktop.
- Laptop.
- Tablet.
- Mobile.
- Small mobile screens.

Ensure:
- Navigation remains usable.
- CTAs are easy to reach.
- Text remains readable.
- Illustrations adapt to screen size.
- No horizontal overflow occurs.
- Keyboard navigation works.
- Focus indicators remain visible.
- Reduced-motion preferences are respected.

## 6 BIS.6 Homepage acceptance criteria

The homepage is considered complete only if:

1. The application opens on the homepage.
2. The main CTA opens the inspector.
3. Navigation between the two pages works.
4. Direct navigation works where supported.
5. Refreshing a page does not produce a routing error.
6. The existing inspection workflow remains functional.
7. The seven transaction states are still correctly displayed.
8. Mock testing remains operational.
9. Light and dark themes work on both pages.
10. Both pages are responsive.
11. The homepage contains no misleading claims or fabricated live data.

**Important:** Deliver the complete implementation of the homepage as part of the project, not just a visual mockup or a design proposal.

# 7. RESULT CARD — INFORMATION HIERARCHY

The result area must appear only when an inspection has produced a result.

Use a subtle reveal animation:

- Opacity transition.
- Small vertical translation.
- Approximately 220ms.
- Respect reduced-motion preferences.

The result card must prioritize the information that matters most.

## 7.1 Status header

Display:
- Status icon.
- Human-readable state.
- Short explanation.
- Network information where relevant.

Use consistent semantic colors.

## 7.2 Transaction progress stepper

Create a four-step visual progress indicator:

1. Signed & Sent.
2. Included in Block.
3. Executed.
4. Final Status.

The stepper must reflect the actual transaction state.

Expected presentation:

| State | Stepper behavior |
|---|---|
| Confirmed Success | All steps completed |
| Confirmed Failure | First three completed, final step failed |
| Pending | Sent completed, inclusion pending |
| Receipt Unavailable | Sent and inclusion known, later steps incomplete |
| Unknown | No confirmed progression; explain that the transaction was not found |
| Lookup Failed | Do not imply transaction progress is known |
| Invalid Input | Hide the stepper |

Do not communicate unverified blockchain events as confirmed facts.

Use icons and labels in addition to color.

## 7.3 Execution fee hero

When exact fee information is available, make it the visual focal point.

Example:

`0.000042 ETH`

Underneath:

`21,000 gas × 2 gwei = 42,000,000,000,000 wei`

The values above are illustrative only.

Use actual backend data.

Display the fee only when the necessary values are available and valid.

Never display fabricated zero values or calculate fees from missing information.

## 7.4 Metadata grid

Create a responsive key-value layout.

Potential fields:

- Network.
- Chain ID.
- Transaction Hash.
- Block Number.
- Gas Used.
- Effective Gas Price.
- Execution Fee.
- Checked At.

Only display fields supported by the actual response.

Long values should wrap or truncate safely.

For transaction hashes:
- Display a shortened version.
- Preserve the full value for copying.
- Provide a one-click copy action.

Example:

`0xb575…ee54`

Copy interaction:
- Copy the full hash.
- Display a temporary `Copied!` confirmation.
- Provide accessible feedback.
- Handle clipboard errors gracefully.

## 7.5 Contextual action bar

Display actions according to the actual state.

| State | Available action |
|---|---|
| Pending | Refresh |
| Receipt Unavailable | Retry |
| Lookup Failed | Retry |
| Confirmed Success | No retry action required |
| Confirmed Failure | No retry action required |
| Unknown | No retry action |
| Invalid Input | Correct input |

Refresh and Retry must reuse the current network and hash.

They must call the actual inspection workflow, not merely update the interface.

---

# 8. INTERACTION QUALITY & MICRO-INTERACTIONS

Every interaction should feel intentional and responsive.

Implement:

- Smooth button hover states.
- Active press feedback.
- Focus-visible rings.
- Subtle card transitions.
- Loading indicators.
- Skeleton placeholders where appropriate.
- Toast feedback for copy actions.
- Clear disabled states.
- Smooth result reveal.
- Consistent error feedback.

Avoid unnecessary animations.

Support:

```css
@media (prefers-reduced-motion: reduce)
```

When reduced motion is enabled, remove or minimize nonessential movement.

Do not allow animations to delay important user actions.

---

# 9. RESPONSIVENESS

The interface must work properly on:

- Large desktop screens.
- Standard laptops.
- Tablets.
- Small mobile screens.

Test the layout at representative widths:

- 1440px.
- 1024px.
- 768px.
- 390px.
- 320px.

On mobile:
- Use a single-column layout.
- Keep input controls usable.
- Avoid horizontal overflow.
- Ensure buttons have sufficient touch targets.
- Adapt the metadata grid.
- Allow the transaction stepper to remain understandable.
- Avoid excessively small technical text.

Responsive design must be implemented in CSS, not through JavaScript device detection.

---

# 10. ACCESSIBILITY

The application must remain usable without a mouse.

Implement:

- Semantic HTML.
- Correct labels.
- Keyboard navigation.
- Visible `:focus-visible` indicators.
- Appropriate button types.
- Accessible status messages.
- ARIA live regions.
- Sufficient contrast.
- Accessible error descriptions.
- Meaningful accessible names for icon-only buttons.

Use:

```html
aria-live="polite"
```

for dynamic status updates where appropriate.

Do not use color as the only way to distinguish transaction states.

The theme toggle, paste button, clear button, copy button, submit button, and retry actions must all be keyboard accessible.

---

# 11. SECURITY REQUIREMENTS

Security must not be sacrificed for visual improvements.

## 11.1 Prevent XSS

Never insert untrusted content using unsafe `innerHTML`.

Use:
- `textContent`.
- `document.createElement`.
- Safe DOM manipulation.

Treat the following as untrusted:
- User-provided hashes.
- RPC responses.
- Backend error messages.
- Mock data.
- Network labels when dynamically loaded.

Do not allow untrusted strings to become executable HTML.

## 11.2 Protect sensitive information

Never expose:
- RPC provider API keys.
- Backend secrets.
- Internal stack traces.
- Sensitive server configuration.

Do not store secrets in frontend JavaScript.

## 11.3 Network request reliability

Implement appropriate request handling.

Consider:
- Network failures.
- HTTP errors.
- Malformed JSON responses.
- Unexpected response structures.
- Timeouts.
- Duplicate submissions.
- Requests that complete out of order.

Use `AbortController` where appropriate.

If a newer request replaces an older one, ensure that the older response cannot overwrite the latest result.

Do not silently convert errors into Unknown transaction states.

---

# 12. FUNCTIONAL STATE MANAGEMENT

Even without a framework, keep the JavaScript organized.

Use a clear separation between:

1. DOM references.
2. Application state.
3. Input validation.
4. API communication.
5. Response normalization.
6. Result rendering.
7. Event handling.
8. Theme management.
9. Clipboard interactions.
10. Mock handling.

Avoid duplicating the same logic across different event listeners.

Use small, focused functions.

Possible structure:

```javascript
validateHash()
inspectTransaction()
normalizeApiResponse()
renderResult()
renderStatus()
renderStepper()
renderMetadata()
renderFee()
handleRetry()
handleRefresh()
copyTransactionHash()
setTheme()
```

These are suggested responsibilities, not mandatory function names.

Preserve existing functions and hooks whenever possible.

Do not create a second source of truth for the same state.

Ensure that UI updates are consistent across all interaction paths.

---

# 13. MOCK MODE & TESTING

Mock support is essential for demonstrating all seven states without depending on a live blockchain node.

If mocks exist, preserve and improve them.

Verify that the following scenarios can be tested independently:

1. Confirmed Success.
2. Confirmed Failure.
3. Pending.
4. Receipt Unavailable.
5. Unknown.
6. Lookup Failed.
7. Invalid Input.

For Invalid Input, verify that no backend request is sent.

For the other states, verify that the expected API or mock response is correctly interpreted.

## 13.1 Functional test cases

Test:

- Valid hash submission.
- Invalid short hash.
- Invalid long hash.
- Missing `0x` prefix.
- Invalid hexadecimal characters.
- Network selection.
- Successful inspection.
- Failed transaction.
- Pending refresh.
- Receipt retry.
- RPC failure retry.
- Unknown transaction.
- Clipboard paste.
- Clipboard copy.
- Clear input.
- Theme switching.
- Keyboard submission.
- Multiple rapid submissions.
- Out-of-order API responses.
- Malformed API responses.

## 13.2 Regression testing

Confirm that:
- Existing DOM hooks still work.
- Existing API payloads remain compatible.
- Existing mock files still work.
- Existing backend routes remain valid.
- No build step has been introduced.
- No existing test capability has been removed.

---

# 14. VISUAL QUALITY CONTROL

Do not consider the work finished simply because the CSS has been written.

If browser tooling is available:

1. Launch the application.
2. Inspect the page visually.
3. Test the main interactions.
4. Test all seven states.
5. Check the light theme.
6. Check the dark theme.
7. Check responsive layouts.
8. Check keyboard navigation.
9. Look for overflow and alignment problems.
10. Fix any visible inconsistencies.

If browser tooling is unavailable, state that visual browser verification could not be performed.

Never claim that a visual or functional test passed unless it was actually executed.

---

# 15. REQUIRED IMPLEMENTATION WORKFLOW

Follow this order.

## Phase 1 — Audit

- Inspect the existing frontend.
- Inspect the backend contract.
- Inspect mock files.
- Inspect tests.
- Map all DOM hooks.
- Identify existing issues.

Deliverable: a concise audit report and compatibility map.

## Phase 2 — Design

- Define the design system.
- Define component hierarchy.
- Define the seven state presentations.
- Define responsive behavior.
- Define interaction behavior.

Deliverable: a clear implementation plan.

## Phase 3 — Implementation

Update:

- `frontend/index.html`
- `frontend/style.css`
- `frontend/app.js`

Preserve the existing architecture and contracts.

## Phase 4 — Testing

- Run existing tests.
- Add or adapt tests where necessary.
- Verify the seven states.
- Verify mock compatibility.
- Verify accessibility.
- Verify responsive behavior.
- Fix regressions.

## Phase 5 — Final Review

Compare the result against the original implementation.

Identify:
- Improvements made.
- Existing functionality preserved.
- Issues fixed.
- Remaining limitations.
- Tests actually executed.
- Tests that could not be performed.

---

# 16. REQUIRED FINAL DELIVERABLES

Your final output must include:

## A. Audit summary

Explain:
- What the original implementation contained.
- Which IDs and hooks were preserved.
- What API contract was discovered.
- How mock mode works.
- Any important existing limitations.

## B. Complete updated source files

Provide the complete contents of:

1. `frontend/index.html`
2. `frontend/style.css`
3. `frontend/app.js`

Do not provide partial snippets or isolated modifications.

The files must be mutually compatible and ready to replace the existing versions.

## C. UX improvements

Summarize:
- Visual redesign.
- Layout improvements.
- Interaction improvements.
- Accessibility improvements.
- Responsive behavior.
- Theme management.
- Transaction-state presentation.

## D. Compatibility report

Explicitly confirm whether:
- The existing API contract is preserved.
- Existing DOM hooks are preserved.
- Mock mode remains functional.
- Static server compatibility is maintained.
- The seven transaction states are handled.
- Invalid input is rejected before API submission.

## E. Test report

Provide a table:

| Test | Result | Evidence / Notes |
|---|---|---|
| Confirmed Success | | |
| Confirmed Failure | | |
| Pending | | |
| Receipt Unavailable | | |
| Unknown | | |
| Lookup Failed | | |
| Invalid Input | | |
| Mock compatibility | | |
| Keyboard accessibility | | |
| Responsive layout | | |
| Dark theme | | |

Use only:
- Passed.
- Failed.
- Not tested.
- Partially verified.

Never mark a test as Passed without actually executing it.

---

# 17. FINAL RULES

1. Inspect before modifying.
2. Preserve before replacing.
3. Improve the UX without changing business logic unnecessarily.
4. Never invent backend fields or transaction information.
5. Never break existing IDs, hooks, mocks, or API mappings.
6. Never use unsafe HTML insertion.
7. Never claim tests were performed when they were not.
8. Do not introduce unnecessary dependencies.
9. Keep the application lightweight.
10. Prioritize clarity, trust, and functional reliability over decorative complexity.

**FINAL OBJECTIVE**

Transform the DeFi Transaction Inspector into a polished, modern, responsive, and reliable Web3 interface while preserving the original application's technical foundations.

The final result must not merely look like a professional FinTech product.

It must behave like one.
````

## Prompt 2 — follow-up

```text
ameliore moi la page de transaction inspector , tu peux mieux faire partout
```

## Prompt 3 — animation and polish (new session, same day)

```text
https://github.com/richardghostr/Projet-Prompt-Engineering- HERE IS THE REPOSITORY LINK TO OUR PROJECT I WANT TO IMPROVE THE FRONTEND AND MAKE IT MORE ANIMATED AND PROFESSIONAL
```

## Prompt 4 — follow-up to prompt 3

The assistant offered three next steps (check the result in Chrome, commit on a branch and open a
pull request, record the request in this log). The answer:

```text
do all
```

## Prompt 5 — review request after the pull request was opened

```text
you can do better take your time
```

## Prompt 6 — motion v2

```text
you can do better , put verry go animation and unique transition to give better visual , take your time , the  goal is to have a very good frontend . check the ux design on the web , i trust in you
```

## Deviations from the prompt (what was done differently, and why)

- **Section 16.B** asked for the complete files in the answer. They were written directly into the
  repository instead (reviewable in the commit), not pasted into the chat.
- **Two backend changes** (section 3.4 says to check before adding routes): `/inspector` and the 7
  mock files were added to the fixed static list of `backend/src/server.ts`, because mock mode did not
  exist and `/inspector` was not served. `backend/test/server.test.ts` covers both.
- **Section 13.2** ("no build step") is respected; no new dependency was added.
