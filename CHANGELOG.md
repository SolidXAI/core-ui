# Changelog

All notable changes to this project will be documented in this file.

---

## [0.1.24-beta.21] - 2027-01-02

### Other

- Refactor agent hub components to remove linked secrets handling

## [0.1.24-beta.20] - 2026-12-31

### Added

- enhance metadata for link-card and status widgets with detailed property descriptions
- show the tool's own text on approval cards
- one look, wording and motion across every screen
- add built-in group handling and update related components
- simpler agent sub-screens and a readable session timeline
- enhance agent connection inputs and handling
- start a new agent as a conversation that makes room for the draft
- give a skill's text the page, with details or Ozzy beside it on request
- give tool groups and tools the whole page, with Ozzy in a panel on request
- agent editor with a fixed header, test chat on request and no unfinished features
- fit the built-in tool groups on one hub page and in the tool picker
- show built-in tools that are not built yet as "Coming soon"
- simpler Agents, Tools and Skills lists, and display names for tools and skills

## [0.1.24-beta.19] - 2026-12-30

### Added

- pick a shared connection for a tool group
- Enhance external connection handling with API key support and validation improvements
- Enhance external connection provider setup with API key support

### Other

- adjust max-width for datepicker month-year label to allow inline overrides

## [0.1.24-beta.18] - 2026-12-29

### Added

- update references from Solid Native to Ozzy across the application

## [0.1.24-beta.17] - 2026-12-28

### Added

- add Skills Hub page with skill management features
- Add external connections management and provider guide
- implement layout-targeted routing and add LayoutNotFoundPage component
- add support for named custom frontend layouts and validation logic
- enhance tools hub data and agent socket functionality
- add tools hub functionality with routing, data handling, and configuration tests
- add agent hub data and routes, implement agent proposal functionality

## [0.1.24-beta.16] - 2026-12-24

### Fixed

- don't crash when the stored filter object has no groupFilter
- say "another tab" only when another tab took the chat over

### Documentation

- the agent has moved to the AgentHub runtime

## [0.1.24-beta.15] - 2026-12-23

### Added

- choose Native or CLI provider (ACP) for an agent
- rebuild the API keys tab as provider cards, with per-model switches and a Default models dialog
- Providers page with two tabs, ACP providers and API keys; remove the CLI Sign-in tab
- a Sign-in tab to choose account or API keys for each CLI provider
- SolidX notebook, tokens and labels; page scrolls; switch and markup fixes
- enhance UI iusing SolidX components
- T3-style on/off switch per provider; Install for registry providers
- Providers page loads at once and follows background checks
- Providers page uses the SolidX login through core; read-only for non-admins
- Providers page and clearer provider status in the chat picker
- show stop-reason and runtime notices and slash-command hints
- add support for execution modes and adapter controls in AgentModelIndicator and SolidAgentChat components

### Fixed

- no false connection-lost dialog after choosing another provider
- let a refused chat be left by choosing another provider
- SolidX with no model cannot be picked in the provider menu
- show why a chat was refused instead of a lost connection
- open on SolidX when an agent's own CLI provider is turned off
- build the provider-models URL from the backend root, not the agent URL
- removing a provider also clears the default-model slots that used it
- show the "started a SolidX chat instead" note as a neutral standalone notice
- start on SolidX when a chat's provider is turned off instead of blocking
- theme the loading card and restore the agent switcher
- enhance disabled state handling in AgentContextPill and AgentModelIndicator components
- disable New chat while the picked provider is off, and start a new chat when its provider is picked again
- simplify provider status messages and enhance placeholder styling
- add backoff limit to Models polling and prevent switch flicker on stale polls
- preserve reasoning and speed when restarting an expired chat session
- only the reasoning levels a CLI offers, unavailable providers block the chat, steadier model list
- keep every open approval card across a reconnect
- review fixes M14-M19 for the chat and the Providers page
- update code background color for better visibility
- fetch the model list again until it is complete
- restart an expired history chat on its own provider and model
- send only changed settings in update_session
- drop Antigravity-only effort and speed checks, use the catalog like other providers
- treat -vl models as vision, drop leftover OpenCode thinking check
- rank dynamic effort first, hide effort menu when only Off is offered
- drop hardcoded Cursor fast toggle, use catalog speed tiers only
- drop the Codex speed toggle and stop showing the previous provider's models after a switch
- list "Default" effort first and show "Off" only when the provider has an off level
- remove unused approve_session approval choice
- hydrate session settings from backend snapshots and preserve resumed threads
- queue concurrent human_request cards and map canonical ACP tool names
- close cancelled approvals and reset them between turns
- preserve exact permission choices and scope auto-approval

### Changed

- remove the Mode menu and CLI controls from the model picker
- update agent provider input placeholders and helper text
- generalize agent context pill visibility and reasoning model checks

### Documentation

- say what the Providers page applies to

### Maintenance

- remove the temporary [agent-prefill] debug logs

### Other

- expect the Providers page to open on API keys
- The Providers page opens on API keys, with ACP providers as the second tab.
- update agent provider list item hover styles for dark theme support

## [0.1.24-beta.14] - 2026-12-23

### Other

- Agent chat: stop a given session, and a sharp live view in the browser pop-up (#343)

## [0.1.24-beta.13] - 2026-12-22

### Added

- implement session storage management for agent runtime and chat components

### Other

- Agent chat: report messages that fail to send or are discarded
- Agent SDK: solidAgent.stop() cancels the chat's current turn

## [0.1.24-beta.12] - 2026-12-18

### Added

- enhance chat history handling with retry functionality and improved error messaging
- implement connection recovery and blocking for SolidAgentChat component
- add LlmRetry event handling and corresponding widget
- enhance Solid Agent components with improved styling and functionality

### Changed

- remove unused handleSelectAgent function and update comments for clarity

### Other

- Refactor agent chat components and update types, removed usage of solidx as a runtime from everywhere.

## [0.1.24-beta.11] - 2026-12-16

### Other

- 4d react-router 8

## [0.1.24-beta.10] - 2026-12-16

### Fixed

- call SolidPopoverContent hooks unconditionally; use fillOpacity in the column selector icon
- refresh after posting without an isSuccess effect; revert unplanned Radix dialog bump

### Other

- 4c React 19, @types/react 19, peer ^18.2.0 || ^19.0.0
- 4c React 18.3.1, widen react peer to ^18.2.0
- 4b @reduxjs/toolkit 2, react-redux 9

## [0.1.24-beta.9] - 2026-12-16

### Fixed

- keep typed text when the view's fields finish loading
- refresh the message list right after a post succeeds

## [0.1.24-beta.8] - 2026-12-16

### Other

- 4b @reduxjs/toolkit 2, react-redux 9 (#339)

## [0.1.24-beta.7] - 2026-12-16

### Fixed

- keep react-dropzone 20 hidden input visible to tests
- clear child margins in converted gap stacks
- Tailwind 4 parity for space-y stacks with typography children
- Tailwind 4 parity (unlayered utilities, border style, renamed classes)

### Other

- 4a-3 gridstack 14, @xyflow/react 13, lucide-react 1.x
- 4a-2 react-datepicker 9, react-dropzone 20
- 4a-1 react-markdown 10, html-react-parser 6, react-chartjs-2 6, react-diff-viewer-continued 4
- Tailwind 4 in core-ui

## [0.1.24-beta.6] - 2026-12-15

### Added

- enable PDF attachments in AgentComposer and SolidAgentChat
- enhance attachment upload functionality and add local agent context file

### Other

- UI outdated r4 (#337)

## [0.1.24-beta.5] - 2026-12-14

### Other

- drop six unused dependencies (#335)

## [0.1.24-beta.4] - 2026-12-11

### Other

- Kotak SBOM remediation release 2 (#333)

## [0.1.24-beta.3] - 2026-12-11

### Other

- Kotak SBOM remediation release 1 (#332)

## [0.1.24-beta.2] - 2026-12-10

### Added

- add session cancellation notice and related styles for improved user experience
- enhance job selection and cancellation features in AgentJobsInboxPage
- add AgentSessionCancelDialog styles and enhance session cancellation UI

### Fixed

- disallow reusing current password on force password change (#322)
- prevent audit trail overflow across screen sizes (#295)
- show success toast after form view deletion (#294)

### Other

- Patch/UI changes (#328)
- patched unwanted padding in dark theme (#327)
- Refactor AgentJobsInboxPage and related components

## [0.1.24-beta.1] - 2026-12-08

### Added

- enhance widget handling by supporting multiple widgets in replies and updating related parsing functions

### Fixed

- update filter logic to include 'queued' status and improve user feedback messages

## [0.1.24-beta.0] - 2026-12-07

### Added

- refactor session rename functionality to use div instead of form and update event handling
- enhance AgentSessionExpireSelectedHeaderAction with improved UI and functionality
- add AgentSessionExpireSelectedHeaderAction component and register it
- update AgentOldDataCleanupDialog styles and remove intro text for improved layout
- enhance AgentOldDataCleanupDialog with linked and orphan records display
- add AgentOldDataCleanupDialog component and integrate into AgentRegistryEditorPage
- add agentProcessDefaultReadyFilterOnBeforeListDataLoad function and register it

### Fixed

- handle null checks in transformRulesToFilters to prevent unfiltered results

## [0.1.23] - 2026-12-07

### Added

- add readOnly support to LinkPicker for builtin agents
- enhance agent dashboard with Breakdown component and pagination styles
- agent dashboard added
- add webhook URL support in AgentRegistryEditorPage and update related styles
- add error handling with toast notifications in useRelationEntityHandler (#320)
- integrate SolidAgentMarkdown for rendering Markdown messages in SolidStatusChatWidget
- add generation settings to AgentRegistryEditorPage and enhance row button handling in SolidListView
- add onStartNewSession prop to chat components for session management
- implement default empty state widget for agent chat and update registry
- update default inbox sorting to started date
- Enhance agent event handling with widget support and public event subscription
- add navigation for diff changes in comparison dialog
- enable dynamic field to respect disabled and readonly attributes (#313)
- Display agent context compaction status
- enhance agent configuration comparison with tools and general configuration sections
- Show and control the AgentHub agent's browser in the chat
- add sessionId filter to inbox functionality and update related components
- add hostRefId to inbox filters and display in AgentJobsInboxPage
- support multi-agent switching, workspace detection, and thread isolation
- calculate and display step and total durations for multi-step agent threads
- added fixes related to agenthub cli
- lock name/module and prevent deletion of built-in agents
- extract provider dropdown and session list components
- add granular provider authentication status tracking and retry UI in SolidAgentChat
- add asynchronous provider authentication status checking spinner
- added unauthenticated icon in provider dropdown
- add unauthenticated badge to provider list
- implement infinite scroll pagination and server search Replace client-side page slicing with IntersectionObserver streaming and debounced search.
- added pill for copilot
- added pill for claude
- added pill for antigravity

### Fixed

- update default session title from "New conversation" to "New session" in AgentSessionList and SolidAgentChat components
- update default session title from "New conversation" to "New session" in SolidAgentChat and SolidAiChat components
- alignment issue from start to center (#300)
- make user role popover scrollable (#301)
- preserve false relationCreateInverse in table mapping (#303)
- show loading state when refreshing audit trail. (#304)
- prevent transient none status from overriding starting state in agent browser
- show live execution loader and accurate timer on session resume
- handle status updates correctly in agent events and pending review state
- prevent duplicate sessions, auth flicker, and stale session reuse
- Drop live preview frames left over from an earlier subscription
- Keep the agent's browser live and reachable across chat layouts
- include isSwitchingProvider in loading states for chat history and provider dropdowns
- preserve widget name and event-type defaults in chat widget fallback
- hide delete on built-in cards/trees and display Built-in badge
- worked for timer and effort hiding for non antigravity model
- codex cli tool calling loader issue and ui fix
- update unauthenticated provider tooltip messages in SolidAgentChat
- hover animation issue
- added SolidSpinner and improve history loading state handling
- the flickering of auto loader in chat
- persist selected model preferences and improve sorting for models and reasoning efforts
- hovering issue in chat history
- chat hover issue
- enhance full-screen sidebar UX and layout

### Changed

- remove isBuiltin from detailFields in AgentRegistryEditorPage
- remove builtin agent restrictions and row selection logic
- remove unused imports and adjust styles in chat widgets
- improve chat history row menu hover states and styling in SolidAgent component

### Other

- (#325)
- Refactor code structure for improved readability and maintainability
- remove builtin row selection restrictions and field disabled states
- Agent switcher: registry-driven, active agents only, pinned in Test Hub
- Refactor code structure for improved readability and maintainability
- independent-scenarios: keep the agent browser panel up for a whole authoring turn (#323)
- Refactor typography styles and variables for improved accessibility a… (#302)
- removed isBuiltin
- Fix/computed field blank screen (#298)
- (#316)
- Ft cli provider changes (#317)
- Active filter order (#306)
- Remote testrun preview (#312)
- fix the tool call nooormalization of opencode
- fix the poper css for the provider
- fix the tool call normalization opencode latest version
- fixed the input bar ui issues related to session history
- added auto-loader for session chat messages
- update sidebar resizer hover styles
- fixed the gap of session history loading
- redesign full screen mode of agent
- added pagination support for agent
- cleaned the session history with minimal ui changes and fixed the provider dropdown overflow

## [0.1.23-beta.10] - 2026-12-03

### Added

- add readOnly support to LinkPicker for builtin agents
- support multi-agent switching, workspace detection, and thread isolation
- calculate and display step and total durations for multi-step agent threads
- added fixes related to agenthub cli

### Fixed

- prevent transient none status from overriding starting state in agent browser
- handle status updates correctly in agent events and pending review state
- prevent duplicate sessions, auth flicker, and stale session reuse
- preserve widget name and event-type defaults in chat widget fallback
- hide delete on built-in cards/trees and display Built-in badge
- worked for timer and effort hiding for non antigravity model
- codex cli tool calling loader issue and ui fix

### Other

- (#325)
- Refactor code structure for improved readability and maintainability
- remove builtin row selection restrictions and field disabled states
- Agent switcher: registry-driven, active agents only, pinned in Test Hub
- Refactor code structure for improved readability and maintainability

## [0.1.23-beta.9] - 2026-11-30

### Added

- enhance agent dashboard with Breakdown component and pagination styles
- agent dashboard added
- add webhook URL support in AgentRegistryEditorPage and update related styles

### Other

- independent-scenarios: keep the agent browser panel up for a whole authoring turn (#323)

## [0.1.23-beta.8] - 2026-11-26

### Added

- add error handling with toast notifications in useRelationEntityHandler (#320)

## [0.1.23-beta.7] - 2026-11-26

## [0.1.23-beta.6] - 2026-11-26

### Added

- integrate SolidAgentMarkdown for rendering Markdown messages in SolidStatusChatWidget
- lock name/module and prevent deletion of built-in agents
- extract provider dropdown and session list components
- add granular provider authentication status tracking and retry UI in SolidAgentChat
- add asynchronous provider authentication status checking spinner
- added unauthenticated icon in provider dropdown
- add unauthenticated badge to provider list
- implement infinite scroll pagination and server search Replace client-side page slicing with IntersectionObserver streaming and debounced search.
- added pill for copilot
- added pill for claude
- added pill for antigravity

### Fixed

- update default session title from "New conversation" to "New session" in AgentSessionList and SolidAgentChat components
- update default session title from "New conversation" to "New session" in SolidAgentChat and SolidAiChat components
- show live execution loader and accurate timer on session resume
- include isSwitchingProvider in loading states for chat history and provider dropdowns
- update unauthenticated provider tooltip messages in SolidAgentChat
- hover animation issue
- added SolidSpinner and improve history loading state handling
- the flickering of auto loader in chat
- persist selected model preferences and improve sorting for models and reasoning efforts
- hovering issue in chat history
- chat hover issue
- enhance full-screen sidebar UX and layout

### Changed

- remove isBuiltin from detailFields in AgentRegistryEditorPage
- remove builtin agent restrictions and row selection logic
- improve chat history row menu hover states and styling in SolidAgent component

### Other

- Refactor typography styles and variables for improved accessibility a… (#302)
- removed isBuiltin
- fix the tool call nooormalization of opencode
- fix the poper css for the provider
- fix the tool call normalization opencode latest version
- fixed the input bar ui issues related to session history
- added auto-loader for session chat messages
- update sidebar resizer hover styles
- fixed the gap of session history loading
- redesign full screen mode of agent
- added pagination support for agent
- cleaned the session history with minimal ui changes and fixed the provider dropdown overflow

## [0.1.23-beta.5] - 2026-11-25

### Added

- add generation settings to AgentRegistryEditorPage and enhance row button handling in SolidListView
- add onStartNewSession prop to chat components for session management
- implement default empty state widget for agent chat and update registry
- update default inbox sorting to started date
- Enhance agent event handling with widget support and public event subscription
- add navigation for diff changes in comparison dialog

### Fixed

- alignment issue from start to center (#300)
- make user role popover scrollable (#301)
- preserve false relationCreateInverse in table mapping (#303)
- show loading state when refreshing audit trail. (#304)

### Other

- Fix/computed field blank screen (#298)
- (#316)
- Ft cli provider changes (#317)
- Active filter order (#306)

## [0.1.23-beta.4] - 2026-11-24

### Added

- enable dynamic field to respect disabled and readonly attributes (#313)

## [0.1.23-beta.3] - 2026-11-23

### Added

- Display agent context compaction status

## [0.1.23-beta.2] - 2026-11-23

### Added

- enhance agent configuration comparison with tools and general configuration sections

## [0.1.23-beta.1] - 2026-11-21

### Changed

- remove unused imports and adjust styles in chat widgets

## [0.1.23-beta.0] - 2026-11-21

### Added

- Show and control the AgentHub agent's browser in the chat
- add sessionId filter to inbox functionality and update related components
- add hostRefId to inbox filters and display in AgentJobsInboxPage

### Fixed

- Drop live preview frames left over from an earlier subscription
- Keep the agent's browser live and reachable across chat layouts

### Other

- Remote testrun preview (#312)

## [0.1.22] - 2026-11-20

### Added

- update admin embed documentation to clarify usage of AGENT_EMBED_UI_URL when ADMIN_EMBED_UI_URL is unset
- integrate SolidAgentMarkdown for rendering question text in SolidQuestionChatWidget
- enhance AgentJobsInboxPage with filtering, sorting, and pagination features
- refactor AgentDeploymentPanel to use props for state management and simplify form handling
- update button layout in SolidCancelButton, SolidListView, and SolidTreeView for improved responsiveness (#308)
- enhance AgentJobsInboxPage layout and add resuming state for improved user experience
- enhance error handling in RunDetail and add runFailureMessage function for improved user feedback
- add human review functionality and agent deployment management
- enhance SolidAgentChat header layout with identity slot for improved structure
- implement agent workspace with agent selector and header actions for improved agent management
- enhance LinkPicker and add AddLinksDialog for improved item selection and search functionality
- enhance agent registry editor with new layout options and improved resource handling
- Refactor SolidX Agent chat widgets and introduce new default widgets
- add preview toggle for skill body with Markdown support in AgentSkillRegistryEditorPage
- enhance AgentRegistryEditor and AgentToolRegistryEditor with admin role checks and UI improvements
- add loading state for history in agent chat and update styles

### Fixed

- show and hide responsive controls with core-ui-owned classes (#307)
- update import path for SolidTooltip in DefaultAgentChatHeaderWidget
- update persona preview toggle button to include title attribute for better accessibility
- enable hover effect for disabled step buttons (#296)
- allow optional fields to be skipped in validateEmbedInputs function
- include widget_catalog in session payloads and update skillFields
- render agent markdown tables and code blocks reliably
- update environment variable names to use AGENT_HUB prefix for consistency

### Other

- keep wide dialogs clear of the docked SolidX Agent panel
- keep dropdown menus and dialogs clear of the docked SolidX Agent panel
- Revert "feat: update button layout in SolidCancelButton, SolidListView, and SolidTreeView for improved responsiveness (#308)"
- Feat/env badge (#305)
- after record recover refresh issue fixes (#292)
- make kanban header sticky (#293)
- after record recover refresh issue fixes (#292)
- make kanban header sticky (#293)
- Reapply "module-package dialog: list locally modified files and require acknowledging them before an update"
- Revert "module-package dialog: list locally modified files and require acknowledging them before an update"
- module-package dialog: list locally modified files and require acknowledging them before an update
- added Html format for import data from odoo chatter (#297)
- 7 oct testhub feedback (#289)
- Merge pull request #288 from SolidXAI/fix/refresh-workspace-menu-after-migration
- Kanban dragdrop count (#283)
- M2 m dropdown (#282)
- Recover duplicate toast (#287)

## [0.1.22-beta.5] - 2026-11-17

### Added

- update admin embed documentation to clarify usage of AGENT_EMBED_UI_URL when ADMIN_EMBED_UI_URL is unset
- integrate SolidAgentMarkdown for rendering question text in SolidQuestionChatWidget
- enhance AgentJobsInboxPage with filtering, sorting, and pagination features
- refactor AgentDeploymentPanel to use props for state management and simplify form handling

### Other

- keep wide dialogs clear of the docked SolidX Agent panel
- keep dropdown menus and dialogs clear of the docked SolidX Agent panel

## [0.1.22-beta.4] - 2026-11-16

### Added

- update button layout in SolidCancelButton, SolidListView, and SolidTreeView for improved responsiveness (#308)
- enhance AgentJobsInboxPage layout and add resuming state for improved user experience
- enhance error handling in RunDetail and add runFailureMessage function for improved user feedback
- add human review functionality and agent deployment management
- enhance SolidAgentChat header layout with identity slot for improved structure
- implement agent workspace with agent selector and header actions for improved agent management
- enhance LinkPicker and add AddLinksDialog for improved item selection and search functionality
- enhance agent registry editor with new layout options and improved resource handling
- Refactor SolidX Agent chat widgets and introduce new default widgets

### Fixed

- show and hide responsive controls with core-ui-owned classes (#307)
- update import path for SolidTooltip in DefaultAgentChatHeaderWidget

### Other

- Revert "feat: update button layout in SolidCancelButton, SolidListView, and SolidTreeView for improved responsiveness (#308)"
- Feat/env badge (#305)

## [0.1.22-beta.3] - 2026-11-04

### Added

- add preview toggle for skill body with Markdown support in AgentSkillRegistryEditorPage
- enhance AgentRegistryEditor and AgentToolRegistryEditor with admin role checks and UI improvements

### Fixed

- update persona preview toggle button to include title attribute for better accessibility

### Other

- after record recover refresh issue fixes (#292)
- make kanban header sticky (#293)
- after record recover refresh issue fixes (#292)
- make kanban header sticky (#293)
- Reapply "module-package dialog: list locally modified files and require acknowledging them before an update"
- Revert "module-package dialog: list locally modified files and require acknowledging them before an update"
- module-package dialog: list locally modified files and require acknowledging them before an update

## [0.1.22-beta.2] - 2026-10-30

### Other

- added Html format for import data from odoo chatter (#297)

## [0.1.22-beta.1] - 2026-10-30

### Fixed

- enable hover effect for disabled step buttons (#296)

## [0.1.22-beta.0] - 2026-10-29

### Added

- add loading state for history in agent chat and update styles

### Fixed

- allow optional fields to be skipped in validateEmbedInputs function
- include widget_catalog in session payloads and update skillFields
- render agent markdown tables and code blocks reliably
- update environment variable names to use AGENT_HUB prefix for consistency

### Other

- 7 oct testhub feedback (#289)
- Merge pull request #288 from SolidXAI/fix/refresh-workspace-menu-after-migration
- Kanban dragdrop count (#283)
- M2 m dropdown (#282)
- Recover duplicate toast (#287)

## [0.1.21] - 2026-10-26

### Added

- add confirmation dialog for deleting conversations in SolidAgentChat
- add sessionOwnerKey support across components for user-specific session management
- enhance AgentSessionChatFormWidget with refresh functionality and improved styling
- add AgentSessionChatFormWidget component for session chat interface
- add SolidChatterAuditMessage component with diff viewing capabilities and styling
- added context pill for codex
- added context pill for pi
- added context pill for native agent
- enhance breadcrumb rendering with user key highlighting in AdminTopHeader
- enhance routing queries with user key and action parameters in CardItem, KanbanCard, and SolidListView components
- update agent session comparison UI with improved layout and tooltip support
- enhance agent configuration comparison with no-change messages for prompts, skills, and model configuration
- add agent configuration comparison page and versions panel
- add notification for restarting processes after provider edits
- add AgentContextPill component to display token usage and cost metrics in the composer
- enhance agent availability handling and improve UI for unavailable agents
- adjust tab layout properties for improved responsiveness
- enhance AgentSession components with pagination and loading states
- add AgentSessionComparisonHeaderAction component and integrate into registry
- enhance provider handling with support for custom provider names
- add vision model identification and UI tag for agent models
- implement admin view refresh handling across various components
- add navigation intent handling and routing support in SolidAgent components
- implement beforeSend contributions and public event handling in SolidAgent components
- add module validation and error handling in various editor pages; enhance styling for AgentHubModuleField
- enhance message context handling and add beforeSend support in SolidAgent components
- pass module prop to AgentHubTagsField in multiple editor pages
- add AgentHubModuleField component and integrate module selection in agent, skill, and tool registry editor pages
- enhance ArchivedChatterMessagesPage with advanced filtering and improved UI

### Fixed

- refactor session rename handling to use button click and Enter key for submission
- update type for closeTimerRef to use ReturnType for better type safety
- the cross-session leak and concurrency issue
- pill visibility
- remove duplicate delete button from tree view toolbar (#278)
- update SolidDateTimeField to use ISO string for UTC date formatting (#275)
- show success toast after bulk recovery of soft-deleted records (#277)
- delete button css and prevent cross-session leak
- fix Pi context window tracking with prompt caching and remove codex pill
- simplify notification message for agent restart requirement
- agenthub version display and make sure agenthub ui display remains conflict free from cli integration
- the load history error in agent and infinite console issue
- building was hidden for antigravity cli
- agent auto collapsing while module creation
- redesign stop button and remove tool duration metadata from widgets
- cursor duplicate msgs and widget rendering
- auto hide attachment icon and remove assistant logo from chat
- clean tool call headers and balance activity vertical spacing
- modern clean chatbox for agent ui
- auto model does not support fast or thinking
- Thinking and fast toggle dynamic fetches and cleaned the hardcoded code
- update SDK version in AgentEmbeddingPanel to v4
- argument order issue resolved
- show thumbnails and typed file icons in uploaded (#255)
- runtime related issues and added provider names for session resuming
- removed tags from payload and resolved the conflict of agenthub

### Changed

- remove context pill and related telemetry
- enhance agent context tracking with token limits, session totals, and updated UI pill display

### Other

- Embedded form  workflowfield (#284)
- User profile role (#285)
- Fix/validation error overlapping (#273)
- success toast issue fix while recover duplicate record (#286)
- Fix/automap mobile responsive (#279)
- misaligned custom filter button fixed (#260)
- Fix/kanban improvements (#269)
- Revert "success toast issue fix while recover duplicate record"
- success toast issue fix while recover duplicate record
- merged branch dev with 'ft-cli-provider-changes' branch
- added the search bar for session history and edit button to rename session
- update alignment of session id in agent ui
- version id and model name related issues fixed
- normalize tool names in ui
- removing extra circular buffering animation from manage data model
- added vision support tags for models
- removed unneeded descriptions and version from providers
- changed duplicate microsoft icon (#250)
- WIP fixed mobile responsive issues (#256)
- Refactor code structure for improved readability and maintainability
- added cli providers support and related changes

## [0.1.21-beta.5] - 2026-10-22

## [0.1.21-beta.4] - 2026-10-22

## [0.1.21-beta.3] - 2026-10-22

### Added

- add confirmation dialog for deleting conversations in SolidAgentChat
- add sessionOwnerKey support across components for user-specific session management

### Fixed

- refactor session rename handling to use button click and Enter key for submission
- update type for closeTimerRef to use ReturnType for better type safety

## [0.1.21-beta.2] - 2026-10-22

### Added

- enhance AgentSessionChatFormWidget with refresh functionality and improved styling
- add AgentSessionChatFormWidget component for session chat interface

## [0.1.21-beta.1] - 2026-10-22

### Added

- add SolidChatterAuditMessage component with diff viewing capabilities and styling
- added context pill for codex
- added context pill for pi
- added context pill for native agent
- enhance breadcrumb rendering with user key highlighting in AdminTopHeader
- enhance routing queries with user key and action parameters in CardItem, KanbanCard, and SolidListView components
- update agent session comparison UI with improved layout and tooltip support
- enhance agent configuration comparison with no-change messages for prompts, skills, and model configuration
- add agent configuration comparison page and versions panel
- add notification for restarting processes after provider edits
- add AgentContextPill component to display token usage and cost metrics in the composer
- enhance agent availability handling and improve UI for unavailable agents
- adjust tab layout properties for improved responsiveness
- enhance AgentSession components with pagination and loading states
- add AgentSessionComparisonHeaderAction component and integrate into registry
- enhance provider handling with support for custom provider names
- add vision model identification and UI tag for agent models

### Fixed

- the cross-session leak and concurrency issue
- pill visibility
- remove duplicate delete button from tree view toolbar (#278)
- update SolidDateTimeField to use ISO string for UTC date formatting (#275)
- show success toast after bulk recovery of soft-deleted records (#277)
- delete button css and prevent cross-session leak
- fix Pi context window tracking with prompt caching and remove codex pill
- simplify notification message for agent restart requirement
- agenthub version display and make sure agenthub ui display remains conflict free from cli integration
- the load history error in agent and infinite console issue
- building was hidden for antigravity cli
- agent auto collapsing while module creation
- redesign stop button and remove tool duration metadata from widgets
- cursor duplicate msgs and widget rendering
- auto hide attachment icon and remove assistant logo from chat
- clean tool call headers and balance activity vertical spacing
- modern clean chatbox for agent ui
- auto model does not support fast or thinking
- Thinking and fast toggle dynamic fetches and cleaned the hardcoded code
- argument order issue resolved
- runtime related issues and added provider names for session resuming
- removed tags from payload and resolved the conflict of agenthub

### Changed

- remove context pill and related telemetry
- enhance agent context tracking with token limits, session totals, and updated UI pill display

### Other

- Embedded form  workflowfield (#284)
- User profile role (#285)
- Fix/validation error overlapping (#273)
- success toast issue fix while recover duplicate record (#286)
- Fix/automap mobile responsive (#279)
- misaligned custom filter button fixed (#260)
- Fix/kanban improvements (#269)
- Revert "success toast issue fix while recover duplicate record"
- success toast issue fix while recover duplicate record
- merged branch dev with 'ft-cli-provider-changes' branch
- added the search bar for session history and edit button to rename session
- update alignment of session id in agent ui
- version id and model name related issues fixed
- normalize tool names in ui
- removing extra circular buffering animation from manage data model
- added vision support tags for models
- removed unneeded descriptions and version from providers
- added cli providers support and related changes

## [0.1.21-beta.0] - 2026-10-15

### Added

- implement admin view refresh handling across various components
- add navigation intent handling and routing support in SolidAgent components
- implement beforeSend contributions and public event handling in SolidAgent components
- add module validation and error handling in various editor pages; enhance styling for AgentHubModuleField
- enhance message context handling and add beforeSend support in SolidAgent components
- pass module prop to AgentHubTagsField in multiple editor pages
- add AgentHubModuleField component and integrate module selection in agent, skill, and tool registry editor pages
- enhance ArchivedChatterMessagesPage with advanced filtering and improved UI

### Fixed

- update SDK version in AgentEmbeddingPanel to v4
- show thumbnails and typed file icons in uploaded (#255)

### Other

- changed duplicate microsoft icon (#250)
- WIP fixed mobile responsive issues (#256)
- Refactor code structure for improved readability and maintainability

## [0.1.20] - 2026-10-14

### Added

- add archived chatter messages functionality
- Add message metadata display and copy functionality to chat components
- Enhance AI model configuration with Bedrock support and searchable model selection
- Add AgentPersonaHistory component for managing persona history and version comparison
- Enhance agent input handling with optional fields and default values
- Enhance agent chat widget functionality with dynamic metadata and registration improvements
- Enable auto-refresh of chatter messages on form save (#266)
- Enhance Agent Registry Editor with resource preview and tag management
- add AgentToolActivationDialog for tool activation checks and status updates; enhance AgentToolRegistryEditorPage with activation logic

### Fixed

- Improve clipboard copy functionality and handle history loading in AgentRuntime
- simplify button rendering logic for history button
- update spacing for authentication forms using CSS variables (#264)
- preserve menu context across model navigation (#253)

### Changed

- streamline tool activation checks by replacing axios with solidPost and simplifying URL handling
- remove unused imports and components from AdminHeaderActions and SolidAiStudioLayout; simplify Studio visibility logic

### Other

- Fix/sidebar action menu focus (#272)
- fix media list close on perview (#270)
- Update solidx modules (#271)
- User profile menu (#259)
- error toast added for user delete on form view (#261)
- check added for unmapped column (#262)
- clear selection after bulk delete and recover (#263)
- kanban view toast added after delete (#267)

## [0.1.20-beta.1] - 2026-10-13

### Added

- add archived chatter messages functionality
- Add message metadata display and copy functionality to chat components
- Enhance AI model configuration with Bedrock support and searchable model selection
- Add AgentPersonaHistory component for managing persona history and version comparison
- Enhance agent input handling with optional fields and default values
- Enhance agent chat widget functionality with dynamic metadata and registration improvements
- Enable auto-refresh of chatter messages on form save (#266)

### Fixed

- Improve clipboard copy functionality and handle history loading in AgentRuntime
- simplify button rendering logic for history button
- update spacing for authentication forms using CSS variables (#264)
- preserve menu context across model navigation (#253)

### Other

- Fix/sidebar action menu focus (#272)
- fix media list close on perview (#270)
- Update solidx modules (#271)
- User profile menu (#259)
- error toast added for user delete on form view (#261)
- check added for unmapped column (#262)
- clear selection after bulk delete and recover (#263)
- kanban view toast added after delete (#267)

## [0.1.20-beta.1] - 2026-10-13

### Added

- add archived chatter messages functionality
- Add message metadata display and copy functionality to chat components
- Enhance AI model configuration with Bedrock support and searchable model selection
- Add AgentPersonaHistory component for managing persona history and version comparison
- Enhance agent input handling with optional fields and default values
- Enhance agent chat widget functionality with dynamic metadata and registration improvements
- Enable auto-refresh of chatter messages on form save (#266)

### Fixed

- Improve clipboard copy functionality and handle history loading in AgentRuntime
- simplify button rendering logic for history button
- update spacing for authentication forms using CSS variables (#264)
- preserve menu context across model navigation (#253)

### Other

- Fix/sidebar action menu focus (#272)
- fix media list close on perview (#270)
- Update solidx modules (#271)
- User profile menu (#259)
- error toast added for user delete on form view (#261)
- check added for unmapped column (#262)
- clear selection after bulk delete and recover (#263)
- kanban view toast added after delete (#267)

## [0.1.20-beta.0] - 2026-10-08

### Added

- Enhance Agent Registry Editor with resource preview and tag management
- add AgentToolActivationDialog for tool activation checks and status updates; enhance AgentToolRegistryEditorPage with activation logic

### Changed

- streamline tool activation checks by replacing axios with solidPost and simplifying URL handling
- remove unused imports and components from AdminHeaderActions and SolidAiStudioLayout; simplify Studio visibility logic

## [0.1.19] - 2026-10-08

### Added

- add skill type selection and readonly note in AgentSkillRegistryEditorPage; enhance styling for general section in AgentToolRegistryEditorPage
- enhance AgentSessionsPanel with event pagination and search functionality
- implement input handling and error display for agent setup in embedded chat
- add AgentEmbedPage for embedding agents in external applications
- refine UI components and enhance agent activity display with improved styles and functionality
- add AgentModelIndicator component and integrate model assignments into SolidAgentChat
- enhance agent chat and registry editor with new features and UI improvements
- add AgentProcessesPanel and integrate with AgentSessionsPanel for process management
- add AgentProcessNeedsRestartListWidget and integrate agent process management actions
- Refactor Agent Registry components and styles
- Enhance Agent Registry with new Editor Page and CSS
- enhance agent authentication and session management with agentId support
- implement AgentRegistryAuditPanel for agent skill and tool registry editors with responsive design
- add inputContext support to SolidAgent components for enhanced message handling
- enhance agent skill and tool registry editor with validation and error handling
- add agent skill and tool registry editor pages with routing
- implement delete model dialog with preview and confirmation steps
- add kanban card selection and filtering features
- introduce SolidListRowActionEvent type for custom row actions

### Fixed

- prevent clear and remove actions in SolidAutocomplete when disabled or readOnly (#258)
- remove height attribute from SolidAgentEmbedded component in agent skill and tool registry editor pages
- decimal handling and validations (#247)
- chatter artifact in solid enterprise theme (#238)
- align datasource table checkboxes
- improve dark command text
- resolve tree view button display issue

### Changed

- rename AgentType to AgentRuntimeType and update related components for consistency
- rename WorkflowSecretSuggestionRecord to SecretSuggestionRecord and update related references

### Maintenance

- sync AppSidebar with dev

### Other

- Refactor code structure for improved readability and maintainability
- Enhance Agent Tool Registry Editor with runtime status and workflow management
- solid agent interface changes
- Agent Type changes for agent interface
- Solid agent interface changes
- onetomany filter issue fixed and applied filter label fixed (#254)
- change password field toast added (#249)
- Refactor code structure for improved readability and maintainability
- Fix mobile menu icon upload layout (#241)
- Fix/user name display (#234)
- Soft delete recover (#246)
- entity read permission open in view mode default (#245)
- Dashboard table header (#244)
- lightbox close 2 clicks small fix
- fix media preview close issue while multiple media
- breadcrumb issue fixed
- nav bar of mobile fixed

## [0.1.19-beta.1] - 2026-10-07

### Added

- add skill type selection and readonly note in AgentSkillRegistryEditorPage; enhance styling for general section in AgentToolRegistryEditorPage
- enhance AgentSessionsPanel with event pagination and search functionality
- implement input handling and error display for agent setup in embedded chat
- add AgentEmbedPage for embedding agents in external applications
- refine UI components and enhance agent activity display with improved styles and functionality
- add AgentModelIndicator component and integrate model assignments into SolidAgentChat
- enhance agent chat and registry editor with new features and UI improvements
- add AgentProcessesPanel and integrate with AgentSessionsPanel for process management
- add AgentProcessNeedsRestartListWidget and integrate agent process management actions
- Refactor Agent Registry components and styles
- Enhance Agent Registry with new Editor Page and CSS
- enhance agent authentication and session management with agentId support
- implement AgentRegistryAuditPanel for agent skill and tool registry editors with responsive design
- add inputContext support to SolidAgent components for enhanced message handling
- enhance agent skill and tool registry editor with validation and error handling
- add agent skill and tool registry editor pages with routing
- implement delete model dialog with preview and confirmation steps
- add kanban card selection and filtering features

### Fixed

- prevent clear and remove actions in SolidAutocomplete when disabled or readOnly (#258)
- remove height attribute from SolidAgentEmbedded component in agent skill and tool registry editor pages

### Changed

- rename AgentType to AgentRuntimeType and update related components for consistency
- rename WorkflowSecretSuggestionRecord to SecretSuggestionRecord and update related references

### Other

- Refactor code structure for improved readability and maintainability
- Enhance Agent Tool Registry Editor with runtime status and workflow management
- solid agent interface changes
- Agent Type changes for agent interface
- Solid agent interface changes
- onetomany filter issue fixed and applied filter label fixed (#254)
- change password field toast added (#249)
- Refactor code structure for improved readability and maintainability

## [0.1.19-beta.0] - 2026-09-28

### Added

- introduce SolidListRowActionEvent type for custom row actions

### Fixed

- decimal handling and validations (#247)
- chatter artifact in solid enterprise theme (#238)
- align datasource table checkboxes
- improve dark command text
- resolve tree view button display issue

### Maintenance

- sync AppSidebar with dev

### Other

- Fix mobile menu icon upload layout (#241)
- Fix/user name display (#234)
- Soft delete recover (#246)
- entity read permission open in view mode default (#245)
- Dashboard table header (#244)
- lightbox close 2 clicks small fix
- fix media preview close issue while multiple media
- breadcrumb issue fixed
- nav bar of mobile fixed

## [0.1.18] - 2026-09-17

### Added

- add support for retrieving and applying multiple saved filters in SolidTreeView
- enable support for multiple saved filter items in SolidCardView and SolidKanbanView
- add toast notifications for saved filter actions and update error messages

### Fixed

- formatting
- ensure saved filter replaces active filters when multiple saved filters are not allowed
- alignment and width - settings grid - encrypt autocomplete inconsistent rendering
- update logo positioning and sizing for improved layout and responsiveness
- validation error absolute position to relative
- added input classname to  input fields sharing same visibilty, fixing the improper alignment of the form

### Changed

- remove refresh button from version history component

### Other

- view widget issue fix when parent has read permissions only
- Refactor theme styles for solid-light-enterprise and solid-light-modern
- Restore multiple saved filters support (revert revert of #210)
- Fix vertical alignment in datasource introspection table cells
- Enhance dark theme support for SolidJsonEditor with improved styling
- - IAM -> User form break - Solid fields following consistent height

## [0.1.18-beta.2] - 2026-09-15

### Fixed

- formatting
- alignment and width - settings grid - encrypt autocomplete inconsistent rendering
- validation error absolute position to relative
- added input classname to  input fields sharing same visibilty, fixing the improper alignment of the form

### Changed

- remove refresh button from version history component

### Other

- - IAM -> User form break - Solid fields following consistent height

## [0.1.18-beta.1] - 2026-09-08

### Other

- view widget issue fix when parent has read permissions only

## [0.1.18-beta.0] - 2026-09-07

## [0.1.17] - 2026-09-07

### Added

- enable support for multiple saved filters in SolidGlobalSearchElement and SolidListView

### Fixed

- enhance error handling for missing field metadata in SolidListView
- stabilize logo spacing across zoom levels
- vertically center logo and form in split layouts
- remove redundant styles for auth logo positioning and sizing
- adjust auth logo positioning and sizing for improved layout
- update auth logo positioning and sizing for better responsiveness
- prevent stale action response from affecting breadcrumb display
- recover button greyed out state to active
- improve mobile responsiveness for settings workspace and AI model config card
- json editor proper scroll and render
- explorer footer in smaller viewport
- update error message summary to use ERROR_OCCURED instead of SEND_REPORT
- locale dropdown is rendered outside the viewport
- selection static alignment and out of view rendering of dropdown
- alignment issue in Explorer JSON editor footer
- update sidebar collapsed state handling for mobile view
- alignment and validation error rendering
- scroll behaviour for explorer in settings at mobile viewport
- checkbox grid layout fix in fiield metadata form

### Other

- Remove SVG support from menu icon upload restrictions
- Update workspace avatar styles to handle missing images across themes
- Enhance CreateModule and AppSidebar components with menu icon lightbox and workspace avatar support
- Add dark theme styles for datasource introspection components
- Revert "fixed column handling for table in dashboard"
- Revert "feat: enable support for multiple saved filters in SolidGlobalSearchE…"
- bug fix around list ,tree,card,kanban views header button visibility
- missed out grid class in place for settings checkbox in fieldType
- fixed column handling for table

## [0.1.17-beta.2] - 2026-09-04

### Other

- Refactor theme styles for solid-light-enterprise and solid-light-modern

## [0.1.17-beta.1] - 2026-09-04

### Added

- add support for retrieving and applying multiple saved filters in SolidTreeView
- enable support for multiple saved filter items in SolidCardView and SolidKanbanView
- add toast notifications for saved filter actions and update error messages

### Fixed

- ensure saved filter replaces active filters when multiple saved filters are not allowed
- update logo positioning and sizing for improved layout and responsiveness

### Other

- Restore multiple saved filters support (revert revert of #210)
- Fix vertical alignment in datasource introspection table cells
- Enhance dark theme support for SolidJsonEditor with improved styling

## [0.1.17-beta.0] - 2026-08-31

### Added

- enable support for multiple saved filters in SolidGlobalSearchElement and SolidListView

### Fixed

- enhance error handling for missing field metadata in SolidListView
- stabilize logo spacing across zoom levels
- vertically center logo and form in split layouts
- remove redundant styles for auth logo positioning and sizing
- adjust auth logo positioning and sizing for improved layout
- update auth logo positioning and sizing for better responsiveness
- prevent stale action response from affecting breadcrumb display
- recover button greyed out state to active
- improve mobile responsiveness for settings workspace and AI model config card
- json editor proper scroll and render
- explorer footer in smaller viewport
- update error message summary to use ERROR_OCCURED instead of SEND_REPORT
- locale dropdown is rendered outside the viewport
- selection static alignment and out of view rendering of dropdown
- alignment issue in Explorer JSON editor footer
- update sidebar collapsed state handling for mobile view
- alignment and validation error rendering
- scroll behaviour for explorer in settings at mobile viewport
- checkbox grid layout fix in fiield metadata form

### Other

- Remove SVG support from menu icon upload restrictions
- Update workspace avatar styles to handle missing images across themes
- Enhance CreateModule and AppSidebar components with menu icon lightbox and workspace avatar support
- Add dark theme styles for datasource introspection components
- Revert "fixed column handling for table in dashboard"
- Revert "feat: enable support for multiple saved filters in SolidGlobalSearchE…"
- bug fix around list ,tree,card,kanban views header button visibility
- missed out grid class in place for settings checkbox in fieldType
- fixed column handling for table

## [0.1.16] - 2026-08-28

### Added

- implement dark theme styles for workflow editor components
- add hasAnyActiveFilters prop to various components for filter management
- add error message for unsupported media extensions and enhance media type handling

### Fixed

- prevent duplicate session cleared event emission on logout
- apply stored theme before rendering in SolidLoadingState component
- adjust font weights in global search filter overlay for consistency
- update global search filter overlay UI for improved styling and structure
- show direct recover action on archived cards

### Changed

- optimize signOut function and remove unnecessary loading spinner in AuthLayout
- streamline filter handling in SolidChatterHeader and update active filter styles

### Other

- adjust CSS for better responsiveness and readability in various components
- tree-view many-to-one column click action now follows recordClickAction viewmode
- reverted tailwind generated file
- cogwheel layout panel position issue
- primereact css and icons dependancies removed

## [0.1.16-beta.1] - 2026-08-25

### Fixed

- prevent duplicate session cleared event emission on logout
- apply stored theme before rendering in SolidLoadingState component
- show direct recover action on archived cards

### Changed

- optimize signOut function and remove unnecessary loading spinner in AuthLayout

### Other

- adjust CSS for better responsiveness and readability in various components
- tree-view many-to-one column click action now follows recordClickAction viewmode

## [0.1.16-beta.0] - 2026-08-21

### Added

- implement dark theme styles for workflow editor components
- add hasAnyActiveFilters prop to various components for filter management
- add error message for unsupported media extensions and enhance media type handling

### Fixed

- adjust font weights in global search filter overlay for consistency
- update global search filter overlay UI for improved styling and structure

### Changed

- streamline filter handling in SolidChatterHeader and update active filter styles

### Other

- reverted tailwind generated file
- cogwheel layout panel position issue
- primereact css and icons dependancies removed

## [0.1.15] - 2026-08-20

### Added

- enhance media file type handling with dynamic configuration support
- sync form state with API response after save to prevent stale values
- add responsive basis utilities to Tailwind safelist for dynamic layouts
- add isInitialLoad flag to SolidLoadList and SolidBeforeListDataLoad types; enhance filter handling in SolidGlobalSearchElement and SolidListView
- add saved filter properties to SolidCardView and SolidKanbanView

### Fixed

- many-to-one link in listview now follows viewmode set in settings
- adjust line height for header list items in globals.css
- correct class name for search overlay panel and remove unnecessary styles
- update error handling and improve UI label for column selector

### Changed

- remove unused mimeType property from MediaConfig type
- streamline media extension handling in DropzonePlaceholder and helpers
- remove unused defined filter logic and related styles from global search and list view components
- simplify PDFViewer by removing blob URL handling and using direct iframe rendering

### Maintenance

- widen reusable utility safelist in current config

### Other

- fixed formatting
- taking impact of mediaAllowedExtensions in core-ui
- - form viewmode behaviour after save - kanban and card view edit row action
- added form viewmode widget
- admin header actions visibilityu issues
- update styles for search overlay sections and add separator
- clean up in global search element
- changes around global search element css
- Refactor SolidCardView and SolidKanbanView to support imperative handles and enhance filter management; add registry for card and kanban views
- Enhance Kanban and Card components with custom button handling and context menu integration
- Refactor SolidTreeView to resolve saved filter variables and add new helper functions
- resolved on form header
- visibility on kanban, card and tree view
- visibility issues resolved
- show theme toggle
- toggle issue in all views resolved
- search toggle issue
- remove minimal theme
- theme registry name
- light minimal
- disable pointer events also
- taking disabled impact if workflowFieldUpdateEnabled is false and change ui-ux
- some ui bug
- ui fixes
- added modern theme
- setting result tab inline row
- some spacing issue'
- enterprise theme added
- dark theme issues
- solid theme provider changes

## [0.1.15-beta.0] - 2026-08-20

## [0.1.14] - 2026-08-20

### Added

- add MediaUploadPage for uploading media files and integrate with existing components
- enhance PDFViewer with zoom and rotation controls, improve error handling
- add error boundary for PDF rendering in PDFViewer component
- replace default buttons with SolidButton in PDFViewer component
- add pdfjs-dist dependency and update PDFViewer worker configuration
- streamline saved filter application and renaming process in SolidGlobalSearchElement
- update savedFilters state management to handle renaming and immediate application of custom filters
- update mentionable users query and refactor related hooks
- add defined filters support in SolidGlobalSearchElement and SolidListView
- implement saveParentRelationField handling for improved embedded relation management
- add support for embedded relation save and new functionality across form components
- add support for error and finally nodes in workflow definitions and editors
- enhance workflow node editor with topology summary and improved slot display
- enhance workflow definition editor and list functionality
- enhance popup functionality with dynamic buttons and event handling
- add workflow field normalization for form data handling
- enhance archived records handling and pagination in workflow execution
- enhance workflow expression suggestions to include secrets
- add Workflow Execution Detail page and related routes
- update datasource introspection and core types
- add WorkflowAddNodeDialog for node insertion in workflow editor
- enhance workflow node editor with improved layout and new child slot handling
- add workflow definition list and editor pages
- update solid-tailwind-generated.css and solid-core.d.ts

### Fixed

- adjust min-height for PDFViewer component to improve layout consistency
- correct import paths for PublishStatusColumnDefaults in multiple components
- update mention suggestions handling to use response data
- update CSS variables for consistent styling across components
- prevent legacy draft/publish columns from being incorrectly treated as superclass-handled in introspection
- update container class to enforce width and max-width with important flag

### Changed

- remove react-pdf dependency and implement native PDF rendering
- replace radio dot with icon in SolidDropdownMenu and clean up CSS
- remove mobile search element from SolidListView
- simplify save condition for existing records in SolidFormActionHeader
- extract date format resolution into a separate function for better readability
- update WorkflowNodeChildSlotDefinition to use 'case-collection' and add layout option

### Other

- ui fixes
- Refactor MediaCardWidget to use new MediaFileSizeWidget for file size formatting
- update media upload styles and improve dropzone functionality
- handle change password and version info
- tree view sorting removed
- update defined filter badge styles for improved layout and interaction
- use single state and make it hidden only for the mobile
- cleanup global search mobile view
- Implement draft/publish workflow with version history integration and confirmation dialog; refactor SolidFormView to utilize new workflow hooks
- Enhance media field components with error handling and toast notifications for delete and replace actions; update font sizes in CSS for better readability
- changes
- Refactor SolidFormView and SolidVersionHistory components to simplify workflow status handling and remove unused code
- Prevent default behavior on mouse down for custom and grouping filter buttons
- Remove SolidLocale status banner and associated styles
- update WorkflowDefinitionListPage styles for improved layout and readability
- row click action renamed to record click action and take impact in Card, Kanban and tree
- Enhance SolidLocale component with information card and placeholder
- some changes
- remove unnecessary code
- some issues around some import in card and kanban and tree view lightbox added for media and sidebar menu search issue resolved

## [0.1.14-beta.13] - 2026-08-19

### Added

- enhance media file type handling with dynamic configuration support

### Fixed

- many-to-one link in listview now follows viewmode set in settings
- adjust line height for header list items in globals.css

### Changed

- remove unused mimeType property from MediaConfig type
- streamline media extension handling in DropzonePlaceholder and helpers

### Other

- taking impact of mediaAllowedExtensions in core-ui

## [0.1.14-beta.12] - 2026-08-17

### Added

- sync form state with API response after save to prevent stale values

### Other

- fixed formatting
- - form viewmode behaviour after save - kanban and card view edit row action
- added form viewmode widget

## [0.1.14-beta.11] - 2026-08-11

### Added

- add responsive basis utilities to Tailwind safelist for dynamic layouts
- add isInitialLoad flag to SolidLoadList and SolidBeforeListDataLoad types; enhance filter handling in SolidGlobalSearchElement and SolidListView
- add saved filter properties to SolidCardView and SolidKanbanView

### Fixed

- correct class name for search overlay panel and remove unnecessary styles

### Changed

- remove unused defined filter logic and related styles from global search and list view components

### Maintenance

- widen reusable utility safelist in current config

### Other

- admin header actions visibilityu issues
- update styles for search overlay sections and add separator

## [0.1.14-beta.10] - 2026-08-06

### Other

- clean up in global search element
- changes around global search element css

## [0.1.14-beta.9] - 2026-08-06

## [0.1.14-beta.8] - 2026-08-06

### Other

- Refactor SolidCardView and SolidKanbanView to support imperative handles and enhance filter management; add registry for card and kanban views
- Enhance Kanban and Card components with custom button handling and context menu integration
- Refactor SolidTreeView to resolve saved filter variables and add new helper functions
- resolved on form header
- visibility on kanban, card and tree view
- visibility issues resolved

## [0.1.14-beta.8] - 2026-08-05

### Other

- resolved on form header
- visibility on kanban, card and tree view
- visibility issues resolved

## [0.1.14-beta.7] - 2026-08-05

### Fixed

- update error handling and improve UI label for column selector

### Changed

- simplify PDFViewer by removing blob URL handling and using direct iframe rendering

### Other

- show theme toggle
- toggle issue in all views resolved
- search toggle issue
- remove minimal theme
- theme registry name
- light minimal
- disable pointer events also
- taking disabled impact if workflowFieldUpdateEnabled is false and change ui-ux
- some ui bug
- ui fixes
- added modern theme
- setting result tab inline row
- some spacing issue'
- enterprise theme added
- dark theme issues
- solid theme provider changes

## [0.1.14-beta.7] - 2026-08-05

### Fixed

- update error handling and improve UI label for column selector

### Changed

- simplify PDFViewer by removing blob URL handling and using direct iframe rendering

### Other

- show theme toggle
- toggle issue in all views resolved
- search toggle issue
- remove minimal theme
- theme registry name
- light minimal
- disable pointer events also
- taking disabled impact if workflowFieldUpdateEnabled is false and change ui-ux
- some ui bug
- ui fixes
- added modern theme
- setting result tab inline row
- some spacing issue'
- enterprise theme added
- dark theme issues
- solid theme provider changes

## [0.1.14-beta.6] - 2026-07-31

### Other

- ui fixes
- tree view sorting removed
- row click action renamed to record click action and take impact in Card, Kanban and tree
- some changes
- remove unnecessary code
- some issues around some import in card and kanban and tree view lightbox added for media and sidebar menu search issue resolved

## [0.1.14-beta.5] - 2026-07-31

### Other

- ui fixes
- tree view sorting removed
- row click action renamed to record click action and take impact in Card, Kanban and tree
- some changes
- remove unnecessary code
- some issues around some import in card and kanban and tree view lightbox added for media and sidebar menu search issue resolved

## [0.1.14-beta.4] - 2026-07-29

### Added

- streamline saved filter application and renaming process in SolidGlobalSearchElement
- update savedFilters state management to handle renaming and immediate application of custom filters
- add defined filters support in SolidGlobalSearchElement and SolidListView
- update datasource introspection and core types
- update solid-tailwind-generated.css and solid-core.d.ts

### Fixed

- correct import paths for PublishStatusColumnDefaults in multiple components
- update CSS variables for consistent styling across components
- prevent legacy draft/publish columns from being incorrectly treated as superclass-handled in introspection

### Changed

- remove mobile search element from SolidListView

### Other

- Refactor MediaCardWidget to use new MediaFileSizeWidget for file size formatting
- update media upload styles and improve dropzone functionality
- handle change password and version info
- tree view sorting removed
- update defined filter badge styles for improved layout and interaction
- Implement draft/publish workflow with version history integration and confirmation dialog; refactor SolidFormView to utilize new workflow hooks
- Enhance media field components with error handling and toast notifications for delete and replace actions; update font sizes in CSS for better readability
- Refactor SolidFormView and SolidVersionHistory components to simplify workflow status handling and remove unused code
- Prevent default behavior on mouse down for custom and grouping filter buttons
- Remove SolidLocale status banner and associated styles
- row click action renamed to record click action and take impact in Card, Kanban and tree
- Enhance SolidLocale component with information card and placeholder
- some changes
- remove unnecessary code
- some issues around some import in card and kanban and tree view lightbox added for media and sidebar menu search issue resolved

## [0.1.14-beta.3] - 2026-07-29

## [0.1.14-beta.2] - 2026-07-29

### Added

- add MediaUploadPage for uploading media files and integrate with existing components
- enhance PDFViewer with zoom and rotation controls, improve error handling
- add error boundary for PDF rendering in PDFViewer component
- replace default buttons with SolidButton in PDFViewer component
- add pdfjs-dist dependency and update PDFViewer worker configuration

### Fixed

- adjust min-height for PDFViewer component to improve layout consistency

### Changed

- remove react-pdf dependency and implement native PDF rendering

## [0.1.13] - 2026-07-24

### Added

- implement SolidCustomListViewColumn component and integrate into SolidListView
- add SolidCustomListColumn component and integrate into SolidListView

### Other

- add fallback
- Revert "Fix against media"
- changes
- add download url support
- Add  param conditionally
- Fix merge issue
- ui fixes
- add fix in tree view
- UI Fixes
- Add missing import and export permission expressions for improved functionality
- add fixes
- remove absolute method
- Refactor permission handling in SolidCardView, SolidCardViewConfigure, SolidFormView, SolidKanbanView, SolidKanbanViewConfigure, SolidEmptyListViewPlaceholder, SolidListView, SolidListViewConfigure, and SolidTreeView components to utilize new permission utility functions for improved clarity and maintainability.
- rever t chnages
- ui fixes
- Remove unused .codex file
- Add user mention functionality to SolidChatter components
- Add Private Media  support
- Ui Fixes....
- add private media support
- remove force redirect
- Solidx session invalid changes
- add security around chatter
- Add ui fixes

## [0.1.12] - 2026-07-09

### Added

- enhance SolidRichTextField to normalize rich text HTML and update form data on change
- enhance FieldMetaDataForm and FieldSelector with additional props and functionality

### Fixed

- show correct validation error when clearing required many-to-one relation field

### Changed

- enhance migration workflow messaging and commands in DatasourceIntrospectionPage
- improve candidate key selection in getPersistedLastModelViewRoute

### Other

- Refactor SolidRichTextField to normalize Quill rich text HTML on form data update and rendering
- changes to handle quill vulnerability: https://fluidattacks.com/advisories/diomedes
- Enhance Datasource Introspection Page with migration preview copy functionality and improve blocker UI
- Enhance Datasource Introspection Page with migration preview copy functionality and improve blocker UI
- fix ui
- fix feild model ui..........
- css changes for add button
- display icon for core models also
- changes to restore add/edit functionality
- Enhance Datasource Introspection Page with success state indication and clean up Datasources Page by removing unused code
- Add backend health monitoring and reconnect indicator components
- Implement structural updates and optimizations across multiple modules
- Refactor relation display handling and improve field configuration UI
- handle  menus icons and add helper text for setting....
- layout fix across view
- profile avatar remove button not visible propperly
- dark theme issues resolved
- row click action allow only of which is not isSystem marked
- solid dark theme issues
- handle recover and refresh properly across view
- font issues
- key changed
- taking impact of formModeOnRowClick on row click
- auth dark theme issue
- solid form view column layout fix
- update solid-tailwind-generated.css for improved styling consistency
- data source introspection related - Refactor code structure for improved readability and maintainability
- solidx-theme customization variables files added
- come changes pushed
- changes to make explorer editable by default, configurable through an attr i.e readonly in the widget attrs
- added jsoneditor types packages to fix build breaking
- moduleToSeed fix cleanup
- fix test cases
- reverting  stale line
- changes to seed modules only while seeding
- Refactor SolidFormView to simplify defaultEntityLocaleId handling and remove unused isValidIntegerId function
- Enhance SolidFormView and SolidChatterLocaleTabView to validate defaultEntityLocaleId and show workflow info conditionally
- some fixes
- back and studio button duplicate issue
- ui fixes
- Restore Microsoft Active Directory OAuth (revert revert of #97)
- Enhance internationalisation support in form components
- Refactor DatasourcesPage layout and styles; update routes to include Datasource Introspection page
- Add loading state to DashboardPage with spinner and message
- Add Datasource Management functionality with API integration and UI components

## [0.1.11] - 2026-06-23

### Other

- import bug fix

## [0.1.7] - 2026-04-22

### Breaking / Major

**UI Component System Migration**
- Migrated the component library from PrimeReact to a Radix UI / shadcn-based system. All core UI primitives (dialogs, popovers, dropdowns, tooltips, accordions, etc.) are now backed by Radix UI. Icons moved to `lucide-react` and the internal `SolidIcon` system. `@tanstack/react-table` now powers the list view data table.

---

### Added

**Solid Studio**
- New studio landing page and home page (`StudioHomePage`, `StudioLandingPage`) with a dedicated AI studio layout (`SolidAiStudioLayout`) and DOM injection support.

**API Keys Management**
- New `ApiKeysTab` on the user screen with the ability to generate and reveal API keys, including dedicated modals for each flow.

**Agent Settings Screen**
- New settings page for configuring agents.

**AI / LLM Provider Settings**
- New settings section for configuring AI model providers (OpenAI, Anthropic), including per-provider component forms and a model config tab.

**Card View**
- New `card` collection view type added alongside the existing list, kanban, and tree views. Includes card grid, card item, and a card user view layout.

**Lightbox**
- New `SolidLightbox` primitive for media previewing.

**Dynamic Auth Guard**
- Auth guards are now more dynamic: dynamic token saving, configurable `AuthGuard`, plus new `GuestGuard` and `AdminGuard` route guards.

**Layout Registry**
- New `SolidLayoutRegistry` for registering and resolving layouts in a type-safe way.

**Event System**
- Event infrastructure added for solid-core, including MQ message header action events and kanban card events from message queues.

---

### Changed

**Global Search**
- Saved filters now surface in the global search overlay; added keyboard-based navigation with auto-scroll through results.

**List View**
- Refactored context menu, improved row action menu, added datetime column type support, removed shimmer loading placeholder, column selector improvements.

**Form Views**
- Improved field spacing, popup height handling, stepper layout fixes, form header action improvements. `SolidButton` in form view header now correctly forwards all button attributes.

**Kanban View**
- Scroll fix, general cleanup, new kanban card support from MQ messages.

**Tree View**
- Pagination bug fixed, layout fixes, tree table improvements.

**Chatter**
- UI polish pass, chatter message fixes, pagination fixes.

**Import / Export**
- Fixed broken import and export flows; export stepper and UI improved.

**Dark Mode**
- Improved dark mode styling across layout and component surfaces.

**Error Pages**
- New error state components and redesigned error pages.

**`SolidSelect`**
- Now accepts an `id` prop; additional shadcn components exposed; improved type safety on `Dialog` and `List` components.

**Active Menu Item**
- Active sidebar menu item is now visually highlighted.

---

### Fixed

- Fixed redirect behaviour after login in `GuestGuard`
- Fixed `DatePicker` rendering bug
- Fixed `TreeView` pagination
- Fixed JSON view mode rendering bug
- Fixed stepper rendering issues
- Fixed autocomplete field behaviour
- Fixed CodeMirror integration (now uses `SolidCodeEditor` internally)
- Fixed popover positioning and form layout popup issues

---

### Developer Experience

- README added to the repository
- Type-safe layout and component registry
- Removed unused files and legacy docs migration folder

---

## [1.5.0] - 2026-04-08

### Added

**Global toast system**
- `GlobalToast` component, `toastSlice` Redux state, and `sticky` parameter for persistent notifications. Integrated into `Layout` and exported from the library.

**Dashboard filter**
- New `DashboardFilter` component integrated into `SolidDashboard`, enabling variable-based filtering across dashboard pages.

**Dashboard layout API**
- `dashboardLayoutApi` — new RTK Query API for fetching and persisting dashboard layout data.
- `PrimeDataTableWrapper` — new shared wrapper component for data tables within dashboards.
- Extension handlers: `dashboardFormViewChangeHandler`, `dashboardQuestionFieldChangeHandler`, and `dashboardQuestionOnFormLoadHandler` — registered in `registry.ts` and exported from the library.

**`DefaultDateTimeListWidget` registration**
- `SolidDateColumn` and `SolidDatetimeColumn` now register `DefaultDateTimeListWidget` as their default view widget, enabling configurable date formatting in list views.

**Keyboard navigation in global search overlay**
- Arrow keys and Enter now navigate and select items in the global search overlay (`SolidGlobalSearchElement`).

---

### Changed

**Filter management refactored to `SolidGlobalSearchElement`**
- Active filter state has been extracted from `SolidListView` and consolidated into `SolidGlobalSearchElement`, reducing duplication and improving separation of concerns.

**`SolidListView` — back-button filter restoration**
- When navigating back, the list view now correctly reads and reapplies the previously active filters from local storage.

**`SolidListView` — default filters for embedded views**
- Embedded list views now apply their configured default filters on initial load.

**`SolidMediaSingleField` — granular disabled/readonly states**
- `disabled` and `readonly` props are now handled independently, allowing fine-grained control over field interactivity.

**`SolidChatterDateDivider` — human-readable date format**
- Date dividers in the chatter are now formatted to a human-readable string instead of a raw ISO value.

**`SolidChatterAuditMessage` — local time zone**
- Audit field values in the chatter are now displayed consistently in the user's local time zone.

**`SolidDashboard` / `SolidDashboardBody` / `SolidQuestionRenderer` — layout rework**
- Major layout restructuring; improved responsive sizing and rendering. `ChartJsRenderer` updated with better chart configuration.

**Dashboard filter UI**
- `DashboardFilter` UI redesigned; filter inputs and layout reorganised.

**Auth components — dispatch refactor**
- Standardized Redux dispatch pattern across all auth flow components: `SolidLogin`, `SolidRegister`, `SolidForgotPassword`, `SolidResetPassword`, `SolidInitialLoginOtp`, `SolidInitiateRegisterOtp`, `SolidChangeForcePassword`, `GoogleAuthChecking`, `SolidChangePassword`, `SolidNotifications`, `SolidPersonalInfo`, `GeneralSettings`, `SolidExport`, `SolidFormStepper`, `SolidImportDropzone`, `SolidImportTransaction`.

**`SolidAdmin` — layout restructure**
- Internal layout and component structure of `SolidAdmin` refactored.

**`FormPage` — remount on param change**
- `FormPage` now uses a `key` prop derived from route params, triggering a clean component remount when navigating between different form pages.

**`SolidFormView` — audit defaults to chatter**
- The audit button now navigates to the chatter tab by default.

---

### Fixed

- **Navbar path error** — corrected an incorrect path in `navbar-two-menu` that caused broken navigation from menu items.
- **Menu item highlight** — active menu item highlighting now correctly tracks the current route in `navbar-two-menu`.
- **Chatter date not displayed** — fixed chatter messages not showing their date header properly.
- **Date edge cases** — corrected boundary-value handling in date display logic.
- **Audit values in wrong timezone** — audit log field values now display in the user's local time zone.
- **Delete module action** — fixed import/usage error in `DeleteModelRowAction`.
- **M2M unsaved entity guard** — many-to-many relation widgets (`SolidRelationManyToManyField`, `RolePermissionsManyToManyFieldWidget`) now block modifications when the parent entity has not yet been saved, and display an appropriate warning message.
- **Tree view CSS** — additional `globals.css` fixes for tree table wrapper layout.

---

## [0.1.4] - 2026-03-13

### Added

**Tree view**
- `SolidTreeView` — a new hierarchical `TreeTable`-based view component supporting grouping rules, aggregation rules (count/sum/avg/min/max), multi-column sort, filter, per-node pagination, expand/collapse, and create/edit/delete via embedded form dialogs. Permissions and a `beforeTreeDataLoad` extension hook are supported.
- `treeViewRegistry` — new registry (`Map<string, SolidTreeViewHandle>`) with `registerTree`, `unregisterTree`, `getTree`, `hasTree`, and `getRegisteredTreeIds`, mirroring the existing `listViewRegistry` API.
- `TreePage` route component wrapping `SolidTreeView`; route `/admin/core/:moduleName/:modelName/tree` registered with key `"tree"`.
- Both `SolidTreeView` and `treeViewRegistry` are exported from `src/index.ts`.

**Many-to-many list view**
- `DefaultRelationManyToManyListFormEditWidget` — a new widget that renders an embedded `SolidListView` for related M2M records. Includes a "Link existing" `AutoComplete` dialog and a "save parent first" confirmation dialog. Passes `embededFieldRelationType="many-to-many"` to the list view.
- Registered in `registry.ts`; set as the new default view widget for `SolidRelationManyToManyField` (previously used the one-to-many widget).

**One-to-many filter**
- `SolidOneToManyFilterElement` — new filter element using PrimeReact `AutoComplete`, fetching suggestions via `createSolidEntityApi` with `$containsi` on `userKeyField`.
- `SolidRelationOneToManyField` (filter) — new filter field UI with `$in`/`$notIn` operator dropdown and `SolidVarInputsFilterElement` with input type `RelationOneToMany`.
- `InputTypes.RelationOneToMany` added to the `InputTypes` enum.
- `SolidRelationField` (filter) now dispatches to `SolidRelationOneToManyField` when `relationType === 'one-to-many'`.

**Multi-column sort in `SolidListView`**
- `sortField`/`sortOrder` state replaced with `multiSortMeta: { field: string; order: 1 | -1 }[]`.
- `DataTable` uses `multiSortMeta` prop with `sortMode="multiple"` (configurable via layout attrs).
- `SolidListViewHandle.setSort` now takes `nextMultiSortMeta` array; `getState` returns `multiSortMeta`.
- `removableSort` is configurable via `solidListViewLayout.attrs.removableSort` (default `true`).

**Version info panel**
- `SolidVersionInfo` component in account settings — queries `/info/versions` and displays package name, version tag, and repo type (local vs npm) for `solid-core`, `solid-core-ui`, and `solid-code-builder`.
- New RTK Query endpoint `getSolidVersionInfo` added to `solidSettingsApi`; hooks exported from `src/index.ts`.
- "About" tab added to `SolidAccountSettings`.

**Dashboard page**
- `DashboardPage` route component reads `dashboardId` and `dashboardName` from URL params and renders `SolidDashboard`.
- Route `/admin/core/:moduleName/dashboards/:dashboardId` registered with key `"dashboard"`.
- Exported as `AdminDashboardPage` from `src/index.ts`.

**`GroupingComponent`**
- New shared component for defining grouping rules (with date-format options: YYYY, MMM, YYYY-MM, YYYY-MM-DD) and aggregation rules on numeric fields. Used by `SolidTreeView` and `SolidKanbanView`.

**`DefaultDateTimeListWidget`**
- New list widget in `SolidDateColumn.tsx` that uses `DateFieldViewComponent` for configurable date formatting, replacing raw string display.
- `SolidDateColumn` and `SolidDatetimeColumn` now use `DefaultDateTimeListWidget` as their default view widget instead of `DefaultTextListWidget`.

**`modelSequenceFormViewChangeHandler`**
- New `onFieldChange` extension handler: when the `module` field changes, sets `whereClause` on both `model` and `field` fields; when `model` changes, sets `whereClause` on `field` only. Registered in `registry.ts`.

**`failedLoginAttempts` field in `CreateUser`**
- Numeric field added to the user form, visible only in edit mode. Included in both create and update payloads with Yup validation.

**`passwordlessLoginValidateWhat` setting**
- Separate "Password Less Login Method" section added to `GeneralSettings` with Email, Mobile, and Selectable options — distinct from the existing registration method setting.
- `SolidLogin` now reads `passwordlessLoginValidateWhat` (not `passwordlessRegistrationValidateWhat`) to control login flow.

---

### Changed

**M2M persistence model**
- M2M changes are now persisted immediately per-interaction via `handleRelationUpdate` / `linkItem` / `unlinkItem` (individual `PATCH` calls with `${fieldName}Ids[]` and a `"connect"` or `"disconnect"` command), instead of accumulating changes in Formik and submitting them on form save. The `updateFormData` body was disabled to prevent double-writes.
- M2M field population on form load moved from `SolidRelationManyToManyField.initialValue()` to a new `populateFormikWithRelatedEntities` async call triggered by `useEffect([formik.values.id])`, which fetches linked records from the API. This applies to all three M2M widgets (`AutoComplete`, `CheckBox`, `RolePermissions`).
- `RolePermissionsManyToManyFieldWidget` no longer uses Formik state for checkbox tracking; it uses `allOptions` + `currentValues` from `useRelationEntityHandler`.

**`SolidListView` — embedded relation API**
- `handlePopUpOpen` prop split into `handleAddClickForEmbeddedView` and `handleEditClickForEmbeddedView`. All callers updated.
- New props: `embededFieldRelationType: string` and `handleDeleteClick`. When `embededFieldRelationType === "many-to-many"`, the delete button calls `handleDeleteClick(rowData.id)` instead of the normal delete dialog.

**`SolidListView` — delete column visibility**
- Column now shows when `params.embeded === true` (always for embedded M2M), or when `showRowDeleteInContextMenu` is explicitly defined and is not `true`. Context menu delete is hidden when `params.embeded === true`.

**`SolidListView` — view modes source**
- `viewModes` now reads from `solidListViewInitialMetaData.data.viewModes` (API response) instead of mapping `solidListViewLayout.attrs.allowedViews`. `handleViewChange` navigates to the view type path and appends `menuItemId`, `menuItemName`, `actionId`, `actionName` as query params. Same change applied to `SolidKanbanView` and `SolidTreeView`.

**`SolidListView` — `ListPage` remount key**
- The `key` prop on `ListPage` changed from a concatenation of six fields to just `listId`.

**`SolidTreeView` — scrollable layout**
- `TreeTable` is now scrollable with `tableStyle={{ minWidth: "max-content" }}`, `resizableColumns`, and `columnResizeMode="expand"`. Columns get a default `minWidth: "12rem"`. CSS for `solid-treetable-wrapper` moved from inline `<style>` tags to `globals.css`.

**`SolidTreeView` — event rename**
- `onBeforeTreeLoad` renamed to `onBeforeTreeDataLoad` throughout event invocations and type definitions in `solid-core.d.ts`.

**`SolidBooleanField` — `onChange` normalisation**
- `onChange` now wraps the raw PrimeReact `CheckboxChangeEvent` in a normalised synthetic event (`{ target: { name, value, checked }, type: 'checkbox' }`) before calling `fieldContext.onChange`.
- The `useEffect` that auto-set a default value of `"false"` on mount has been removed from both the standard and checkbox-style boolean widgets.

**`buildRelationCustomFilter` — shared and explicit AND**
- Inline `buildCustomFilter` functions removed from individual widgets; replaced with a shared module-level `buildRelationCustomFilter` that uses `$and: [baseFilter, parsedWhereClause]` for explicit AND semantics, supporting an optional `whereClause` attribute.

**`DefaultRelationManyToOneListWidget` — opens in new tab**
- Clicking the many-to-one link now calls `window.open(newPath, "_blank")` instead of `router.push`. Adds a `pi-external-link` icon and a fallback path-segment detection for form pages.

**`SolidGlobalSearchElement` — seeded filter protection**
- Edit and delete buttons in `SavedFilterList` are now hidden for filters where `savedfilter.isSeeded === true`.

**`SolidDashboardVariable` — `selectionStaticValues` parsed from JSON**
- `staticValues` now uses `JSON.parse(dashboardVariable.selectionStaticValues || '[]')` to handle the field being stored as a JSON string rather than an array.

**Passwordless login — "transactional" renamed to "selectable"**
- `"transactional"` replaced with `"selectable"` throughout `SolidLogin.tsx`. The "Transactional" radio button and associated note removed from `GeneralSettings`; the `"transactional"` OTP title case removed from `SolidInitialLoginOtp`.

---

### Fixed

- **M2M field not populated on form edit** — `initialValue()` was unreliable; replaced with `populateFormikWithRelatedEntities` which fetches linked records from the API on load.
- **M2M checkbox null safety** — `handleCheckboxChange` now guards against `formik.values[fieldName]` being `undefined` with a fallback to `[]`.
- **`SolidListView` stale sort closure** — `setQueryString` previously read sort state from a closed-over variable. A `latestMultiSortMetaRef` ref is now kept in sync via `useEffect` to avoid stale values.
- **`SolidShortTextColumn` unintended date coercion** — the `parseIsoDate` function and its detection branch were silently reformatting any ISO-looking string (e.g., identifiers). Removed entirely; date columns now use `DefaultDateTimeListWidget`.
- **`SolidListView` delete toast `severity` undefined** — the `...(severity === "error" ? ...)` spread in `handleDeleteEntity` referenced an undefined `severity` variable. Fixed to use literal `life: 3000` for success and `sticky: true` for error paths.
- **`TreePage` using wrong registry** — `TreePage` was calling `registerListView`/`unregisterListView` with the tree handle; corrected to use `registerTree`/`unregisterTree`.
- **`SolidTreeView` `@/` alias imports** — all `@/` alias imports replaced with relative paths, fixing build failures in environments where the alias is not resolved (also fixed in `modelSequenceFormViewChangeHandler.tsx`, `registry.ts`, `TreePage.tsx`, `SolidRelationManyToManyField.tsx`).

---

### Removed / Cleaned Up

- **PrimeReact built-in column filters** — removed `filterElement`, `filterMatchModeOptions`, `dataType`, `showFilterOperator`, and related imports (~543 lines) from all 16 column components (`SolidBooleanColumn`, `SolidDateColumn`, `SolidDatetimeColumn`, `SolidExternalIdColumn`, `SolidIdColumn`, `SolidIntColumn`, `SolidMediaMultipleColumn`, `SolidMediaSingleColumn`, `SolidSelectionDynamicColumn`, `SolidSelectionStaticColumn`, `SolidShortTextColumn`, `SolidTimeColumn`, `SolidUuidColumn`, `SolidRelationManyToManyColumn`, `SolidRelationManyToOneColumn`, `SolidRelationOneToManyColumn`). The project uses its own custom filter panel (`FilterComponent`).
- **`parseIsoDate` from `SolidShortTextColumn`** — function and `dayjs` import deleted entirely.
- **`@ts-nocheck` from `SolidListView`** — directive removed; explicit type annotations added throughout; duplicate `onClick` prop on the bulk-delete confirm button removed.
- **`console.log` / `console.error` statements** — debug logs removed from `SolidGlobalSearchElement`, `SolidListView`, and `fetchBaseQuery`.
- **Unused imports** — `capitalize` (lodash), `InputSwitch` (primereact), `Link`, `pascalCase`, `KanbanImage`, `SolidLayoutViews`, `FilterOperator`/`FilterRule`/`FilterRuleType`, `DataTableFilterMeta` removed from `SolidListView` and related files.
- **Inline `<style>` in `SolidTreeView`** — `solid-treetable-wrapper` CSS rules moved to `src/resources/globals.css`.

---

## [0.1.3] - 2026-02-25

_(previous release — no changelog entry)_
