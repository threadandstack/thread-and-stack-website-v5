import * as React from 'npm:react@18.3.1'
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { bookingPlan } from '../co-creation-plans.ts'

const SITE_NAME = 'Thread & Stack'

interface Props {
  name?: string
  amountPaid?: number // pence
  variant?: string
}


const CoDesignBuyerConfirmation = ({ name, amountPaid, variant }: Props) => {
  const firstName = name ? name.split(' ')[0] : null
  const amountStr =
    typeof amountPaid === 'number' ? `£${(amountPaid / 100).toFixed(0)}` : null
  const plan = bookingPlan(variant)
  const six = variant === 'co-design-six'
  const packLabel = `Co-Creation Sessions, ${plan.label}`

  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>Your {packLabel} is booked, next steps inside</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={accentBar} />
          <Text style={eyebrow}>Booking confirmed</Text>
          <Heading style={h1}>
            {firstName ? `Thank you, ${firstName}.` : 'Thank you.'}
          </Heading>
          <Text style={text}>
            Your {packLabel} is booked
            {amountStr ? `, ${amountStr} confirmed` : ''}.
          </Text>
          <Text style={text}>
            I'll be in touch within one working day from{' '}
            <strong>br@brendanrodgers.uk</strong> to book your first session.
          </Text>
          <Text style={text}>
            {plan.legacy
              ? (six ? 'Your booking includes six weekly 90-minute sessions, a written write-up after every call, and async access throughout the six weeks.' : 'Your booking includes one 90-minute session.')
              : "One 60-minute session every week, working live in your own workspace. A written write-up after every call. Resources and templates as we go. Your own Slack channel with me between sessions."}
          </Text>
          {!plan.legacy && <Text style={text}>{variant === 'co-creation-monthly' ? '£1,600 a month. Two-month minimum.' : '£3,000 for your first two months.'}</Text>}

          <Hr style={hr} />

          <Heading as="h2" style={h2}>
            Before we meet
          </Heading>
          <Text style={text}>
            Come with <strong>one workflow, product, or narrative</strong> you want to shape
            together. Messy is fine, that's the point.
          </Text>
          <Text style={textSmall}>
            Bring: a rough description of the problem, who it affects today, and what
            "good" looks like. No prep deck required.
          </Text>

          <Hr style={hr} />

          <Text style={footer}>
            If anything looks off, wrong amount, wrong details, or you didn't mean to
            book, just reply to this email or drop me a line at
            br@brendanrodgers.uk and I'll sort it straight away.
          </Text>
          <Text style={signature}>Brendan, {SITE_NAME}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: CoDesignBuyerConfirmation,
  subject: (data: Record<string, any>) =>
    `Your Co-Creation Sessions booking is confirmed, ${bookingPlan(data.variant).label}`,
  displayName: 'Co-Creation Sessions buyer confirmation',
  previewData: { name: 'Jane Doe', amountPaid: 160000, variant: 'co-creation-monthly' },
} satisfies TemplateEntry

const main = {
  backgroundColor: '#ffffff',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif',
  color: '#0d0d0d',
}
const container = { padding: '32px 28px', maxWidth: '560px' }
const accentBar = {
  height: '4px',
  width: '48px',
  backgroundColor: '#1340E8',
  borderRadius: '2px',
  margin: '0 0 24px',
}
const eyebrow = {
  fontSize: '11px',
  letterSpacing: '0.18em',
  textTransform: 'uppercase' as const,
  color: '#1340E8',
  fontWeight: 600,
  margin: '0 0 12px',
}
const h1 = {
  fontFamily: '"Crimson Pro", Georgia, serif',
  fontSize: '32px',
  fontWeight: 600,
  fontStyle: 'italic' as const,
  color: '#0d0d0d',
  lineHeight: 1.15,
  margin: '0 0 20px',
}
const h2 = {
  fontFamily: '"Crimson Pro", Georgia, serif',
  fontSize: '20px',
  fontWeight: 600,
  fontStyle: 'italic' as const,
  color: '#0d0d0d',
  margin: '0 0 12px',
}
const text = {
  fontSize: '15px',
  lineHeight: 1.6,
  color: '#333333',
  margin: '0 0 16px',
}
const textSmall = {
  fontSize: '13px',
  lineHeight: 1.6,
  color: '#666666',
  margin: '0 0 16px',
}
const hr = {
  border: 'none',
  borderTop: '1px solid #ececec',
  margin: '28px 0',
}
const footer = {
  fontSize: '13px',
  lineHeight: 1.6,
  color: '#666666',
  margin: '0 0 16px',
}
const signature = {
  fontFamily: '"Crimson Pro", Georgia, serif',
  fontSize: '15px',
  fontStyle: 'italic' as const,
  color: '#0d0d0d',
  margin: '20px 0 0',
}
