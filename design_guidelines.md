# Trade Show Hero - Design Guidelines

## Design Approach
**System-Based with Gaming UI Patterns**: This is a utility-focused interactive application combining productivity tool aesthetics with subtle gaming elements. The design draws from Linear's clean data presentation and adds game-specific UI patterns (HUD, overlays, stats).

## Core Design Principles
- **Clarity over decoration**: Every UI element serves a functional purpose
- **Professional gaming aesthetic**: Sophisticated, not playful - suitable for business context
- **Information hierarchy**: Critical game stats always visible and scannable
- **Focused interactions**: One primary action at a time to maintain flow

## Typography System
**Font Family**: Inter (Google Fonts)
- Headlines: 700 weight, 40px for H1, 20px for H2, 16px for sections
- Body text: 400-500 weight, 13-15px
- UI labels: 600 weight, 11px uppercase with generous letter-spacing (0.17-0.19em)
- Stat displays: 600 weight, 14px

## Layout & Spacing
**Tailwind Units**: Consistently use 2, 4, 8, 10, 12, 14, 16, 20, 24, 32 for spacing
- Screen padding: 32px (p-8)
- Section gaps: 32px between major sections
- Component padding: 14-24px internal padding
- Micro-spacing: 4-8px between related elements

## Component Library

### Navigation & Headers
**Top Brand Bar**: Sticky, frosted-glass backdrop blur, minimal height (52px), icon + text lockup

### Game Interface Components
**HUD (Heads-Up Display)**: 
- Horizontal stat panels at top
- Individual stat cards: dark background, subtle borders, label above value
- Color-coded values (teal for good, gold for neutral, orange for warnings, red for bad)

**Canvas/Game Area**:
- 960×520px base canvas with responsive scaling
- Rounded container (24px radius) with subtle glow border
- Zone indicators (labels, subtle dividing lines)
- Booth anchor point at bottom center

**Level Selection Cards**:
- 3-column grid layout
- Individual cards with gradient backgrounds
- Hover state: lift effect (-2px translate), border color shift, subtle glow
- Structure: Label → Title → Description

### Overlays & Modals
**Summary Overlay**: 
- Full-screen dark gradient backdrop (88-96% opacity)
- Centered card (360px max-width)
- Results presented as key-value list with dashed borders

### Buttons
**Primary Button**: Gold gradient background, dark text, generous padding, pill-shaped
**Secondary/Ghost Button**: Transparent with gold border, lighter weight
**Button States**: Minimal hover effects (no elaborate interactions)

## Color System
**Base Palette**:
- Deep navy backgrounds (#050712, #0b1020)
- Panel backgrounds: rgba(15, 20, 38, 0.98)
- Gold accent: #f5c86a with teal secondary (#4de6c0)
- Borders: rgba(255, 255, 255, 0.06) for subtle separation
- Text: #f5f7ff (main), #b9c0da (muted)

**Semantic Colors**:
- Success/ICP: Teal (#4de6c0)
- Warning: Orange (#ffb347)
- Danger/Miss: Red (#ff6b81)

## Visual Effects
**Gradients**: Radial gradients for depth (dark navy to darker backgrounds)
**Shadows**: Soft, large shadows (24-80px blur) for floating elements
**Borders**: 1px, subtle opacity, often combined with inner glow effects
**Backdrop Effects**: Blur (18px) for sticky headers

## Game-Specific Patterns
**Avatars/Entities**: Circular markers, color-coded by type, subtle glow for important targets
**Nets/Actions**: Semi-transparent bubbles with stroke borders, animated progress
**Flashing Labels**: Temporary text overlays that appear/disappear on timer
**Hint System**: Bottom-center positioned tooltips, auto-dismiss after 2.6s

## Animations
**Minimal & Purposeful Only**:
- Card hover lifts (transform translateY)
- Opacity fades for hints/tooltips
- Progress-based animations for game actions
- NO decorative scroll animations or ambient motion

## Images
**Hero Image Required**: Yes - `images/trade-show-hero-splash.png`
- Stylized 2D illustration of trade show floor
- Wide aspect ratio (4:3 or wider)
- Positioned in right column of intro screen
- Frame: 24px rounded border, gradient background
- Caption text below image

**Optional Background**: Subtle atmospheric image behind canvas at low opacity (22%)

## Responsive Strategy
- Two-column intro grid collapses to single column on mobile
- Level cards stack vertically below tablet breakpoint
- Canvas scales proportionally maintaining aspect ratio
- HUD stats reflow to vertical stack on narrow viewports

## Key Constraints
- Maximum one active net/action at a time
- Stats always visible during gameplay
- Clear visual feedback for every interaction
- Professional tone maintained throughout (no playful/casual elements)