import * as React from 'react'
import { Body, Container, Head, Heading, Hr, Html, Link, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  link?: string
  minutes?: number
}

const AdminLoginLink = ({ link = 'https://threadandstack.com/admin/login', minutes = 15 }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your sign-in link for the Thread &amp; Stack admin</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={accentBar} />
        <Text style={eyebrow}>Admin sign-in</Text>
        <Heading style={h1}>Here's your sign-in link.</Heading>
        <Text style={text}>
          Open it on the device you asked from. It works once and stops working after {minutes} minutes.
        </Text>
        <Link href={link} style={linkStyle}>
          Sign in to the admin →
        </Link>
        <Hr style={hr} />
        <Text style={footer}>If you didn't ask for this, ignore it. Nobody can sign in without the link.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: AdminLoginLink,
  subject: 'Your Thread & Stack admin sign-in link',
  displayName: 'Admin sign-in link',
  previewData: { link: 'https://threadandstack.com/admin/login?token=example', minutes: 15 },
} satisfies TemplateEntry

const main = {
  backgroundColor: '#ffffff',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif',
  color: '#0d0d0d',
}
const container = { padding: '32px 28px', maxWidth: '560px' }
const accentBar = { height: '4px', width: '48px', backgroundColor: '#1340E8', borderRadius: '2px', margin: '0 0 24px' }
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
const text = { fontSize: '15px', lineHeight: 1.6, color: '#333333', margin: '0 0 16px' }
const linkStyle = { fontSize: '15px', color: '#1340E8', fontWeight: 600, textDecoration: 'none' }
const hr = { border: 'none', borderTop: '1px solid #ececec', margin: '28px 0' }
const footer = { fontSize: '13px', lineHeight: 1.6, color: '#666666', margin: '0 0 12px' }
