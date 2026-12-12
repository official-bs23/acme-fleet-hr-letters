/** Example bodies shared by the API documentation. All names and numbers are invented. */

const ID = (n: number) => `01938f2e-0000-7000-8000-${String(n).padStart(12, '0')}`;
const AT = '2026-12-13T03:00:00.000Z';

export function pageExample<T>(item: T) {
  return { data: [item], meta: { page: 1, per_page: 20, total: 1, total_pages: 1 } };
}

export const DRIVER_EXAMPLE = {
  id: ID(11),
  full_name: 'Abdul Karim',
  full_name_bn: 'আবদুল করিম',
  email: 'abdul.karim@dhaka-movers.example',
  phone: '+8801711000001',
  licence_number: 'DK-0123456789',
  licence_expires_on: '2027-06-30',
  preferred_language: 'bn',
  has_app_access: true,
  created_at: AT,
  updated_at: AT,
};

export const TRUCK_EXAMPLE = {
  id: ID(21),
  registration_number: 'DHAKA-METRO-TA-11-2345',
  registration_expires_on: '2027-03-31',
  insurance_expires_on: '2027-01-15',
  status: 'active',
  created_at: AT,
  updated_at: AT,
};

export const ASSIGNMENT_EXAMPLE = {
  id: ID(31),
  driver_id: ID(11),
  truck_id: ID(21),
  starts_on: '2026-12-13',
  ends_on: '2026-12-17',
  status: 'active',
  assigned_by: ID(1),
  created_at: AT,
  updated_at: AT,
};

export const TRIP_EXAMPLE = {
  id: ID(41),
  assignment_id: ID(31),
  driver_id: ID(11),
  truck_id: ID(21),
  origin: 'Chattogram Port',
  destination: 'Tejgaon, Dhaka',
  status: 'in_progress',
  started_at: AT,
  completed_at: null,
  created_at: AT,
  updated_at: AT,
};

export const DOCUMENT_STATUS_EXAMPLE = { expires_on: '2027-06-30', status: 'valid', days_left: 199 };

export const TEMPLATE_EXAMPLE = {
  id: ID(51),
  code: 'licence-expiry-warning',
  letter_type: 'licence_expiry_warning',
  subject_en: 'Your driving licence expires on {{document.expires_on}}',
  body_en: 'Dear {{driver.full_name}},\nYour licence {{driver.licence_number}} expires on {{document.expires_on}}.',
  subject_bn: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ {{document.expires_on}} তারিখে শেষ হবে',
  body_bn:
    'প্রিয় {{driver.full_name}},\nআপনার লাইসেন্স {{driver.licence_number}} এর মেয়াদ {{document.expires_on}} তারিখে শেষ হবে।',
  version: 1,
  created_at: AT,
  updated_at: AT,
};

export const RULE_EXAMPLE = {
  id: ID(61),
  name: 'Licence expires within 30 days',
  letter_type: 'licence_expiry_warning',
  trigger: 'driver_licence_expiry',
  conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] },
  template_id: ID(51),
  cooldown_working_days: 5,
  is_active: false,
  version: 1,
  created_at: AT,
  updated_at: AT,
};

export const LETTER_EXAMPLE = {
  id: ID(71),
  driver_id: ID(11),
  rule_id: ID(61),
  template_id: ID(51),
  template_version: 1,
  letter_type: 'licence_expiry_warning',
  language: 'bn',
  subject: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে',
  body: 'প্রিয় আবদুল করিম,\nআপনার লাইসেন্স DK-0123456789 এর মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে।',
  status: 'sent',
  read_at: null,
  created_at: AT,
};

export const EXAMPLE_IDS = {
  driver: ID(11),
  truck: ID(21),
  assignment: ID(31),
  trip: ID(41),
  template: ID(51),
  rule: ID(61),
};
