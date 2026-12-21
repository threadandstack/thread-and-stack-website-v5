import * as React from 'react'

export interface TemplateEntry {
  component: React.ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  to?: string
  displayName?: string
  previewData?: Record<string, any>
}

import { template as powerHourBuyerConfirmation } from './power-hour-buyer-confirmation'
import { template as powerHourAdminNotification } from './power-hour-admin-notification'
import { template as coDesignBuyerConfirmation } from './co-design-buyer-confirmation'
import { template as coDesignAdminNotification } from './co-design-admin-notification'
import { template as unleashResourcesConfirmation } from './unleash-resources-confirmation'
import { template as unleashLeadAdminNotification } from './unleash-lead-admin-notification'
import { template as leadVisitorConfirmation } from './lead-visitor-confirmation'
import { template as leadAdminNotification } from './lead-admin-notification'
import { template as adminLoginLink } from './admin-login-link'

export const TEMPLATES: Record<string, TemplateEntry> = {
  'power-hour-buyer-confirmation': powerHourBuyerConfirmation,
  'power-hour-admin-notification': powerHourAdminNotification,
  'co-design-buyer-confirmation': coDesignBuyerConfirmation,
  'co-design-admin-notification': coDesignAdminNotification,
  'unleash-resources-confirmation': unleashResourcesConfirmation,
  'unleash-lead-admin-notification': unleashLeadAdminNotification,
  'lead-visitor-confirmation': leadVisitorConfirmation,
  'lead-admin-notification': leadAdminNotification,
  'admin-login-link': adminLoginLink,
}
