export interface ImportField {
  key: string
  label: string
  required?: boolean
  hint?: string
  aliases: string[]
}

export interface ImportEntity {
  key: 'customers' | 'builders' | 'properties' | 'deals'
  label: string
  description: string
  fields: ImportField[]
}

export const IMPORT_ENTITIES: ImportEntity[] = [
  {
    key: 'customers',
    label: 'Customers',
    description: 'Buyers, tenants, sellers and landlords. Matched on phone, then email, then name.',
    fields: [
      { key: 'name', label: 'Name', required: true, aliases: ['name', 'customername', 'client', 'party', 'contactname'] },
      { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'contact', 'contactno', 'phoneno'] },
      { key: 'email', label: 'Email', aliases: ['email', 'emailid', 'mail'] },
      { key: 'customer_type', label: 'Type', hint: 'buyer / tenant / seller / landlord', aliases: ['type', 'customertype', 'requirement', 'category'] },
      { key: 'company_name', label: 'Company', aliases: ['company', 'companyname', 'firm', 'organisation', 'organization'] },
      { key: 'gstin', label: 'GSTIN', aliases: ['gstin', 'gst', 'gstno'] },
      { key: 'address', label: 'Address', aliases: ['address', 'billingaddress', 'addressline'] },
      { key: 'city', label: 'City', aliases: ['city', 'town'] },
      { key: 'state', label: 'State', aliases: ['state'] },
      { key: 'pincode', label: 'Pincode', aliases: ['pincode', 'pin', 'zip', 'postalcode'] },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'remark', 'remarks', 'comment'] },
    ],
  },
  {
    key: 'builders',
    label: 'Builders',
    description: 'Developers and property owners you source stock from.',
    fields: [
      { key: 'name', label: 'Name', required: true, aliases: ['name', 'builder', 'buildername', 'developer'] },
      { key: 'contact_person', label: 'Contact person', aliases: ['contactperson', 'contact', 'person'] },
      { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'contactno'] },
      { key: 'email', label: 'Email', aliases: ['email', 'mail'] },
      { key: 'city', label: 'City', aliases: ['city', 'town'] },
      { key: 'state', label: 'State', aliases: ['state'] },
      { key: 'rera_number', label: 'RERA no.', aliases: ['rera', 'reranumber', 'rerano'] },
      { key: 'default_fee_value', label: 'Default fee %', aliases: ['fee', 'feepercent', 'brokerage', 'commission'] },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'remark', 'remarks'] },
    ],
  },
  {
    key: 'properties',
    label: 'Properties',
    description: 'Listings. Builder is matched by name; unknown builders are left blank.',
    fields: [
      { key: 'title', label: 'Title', required: true, aliases: ['title', 'property', 'propertyname', 'name', 'pagename'] },
      { key: 'code', label: 'Code', aliases: ['code', 'ref', 'refno', 'id'] },
      { key: 'builder_name', label: 'Builder', hint: 'Matched by name', aliases: ['builder', 'developer', 'owner'] },
      { key: 'property_type', label: 'Property type', hint: 'residential / commercial / industrial / shop / office / warehouse / land', aliases: ['propertytype', 'type', 'category'] },
      { key: 'listing_type', label: 'Listing', hint: 'sale or rent', aliases: ['listingtype', 'listing', 'saleorrent', 'for'] },
      { key: 'status', label: 'Status', hint: 'available / sold / rented', aliases: ['status', 'availability'] },
      { key: 'locality', label: 'Locality', aliases: ['locality', 'area', 'location'] },
      { key: 'city', label: 'City', aliases: ['city', 'town'] },
      { key: 'state', label: 'State', aliases: ['state'] },
      { key: 'area_sqft', label: 'Area (sq ft)', aliases: ['area', 'sqft', 'areasqft', 'size', 'carpetarea'] },
      { key: 'price', label: 'Sale price', aliases: ['price', 'saleprice', 'amount', 'value'] },
      { key: 'monthly_rent', label: 'Monthly rent', aliases: ['rent', 'monthlyrent', 'agreedrent', 'rentamount'] },
      { key: 'description', label: 'Description', aliases: ['description', 'details', 'notes', 'remark'] },
    ],
  },
  {
    key: 'deals',
    label: 'Deals & dues',
    description: 'Closed deals with their agency fee. Customers are matched by phone, email or name; unmatched rows are reported, not guessed.',
    fields: [
      { key: 'customer_name', label: 'Customer', required: true, aliases: ['customer', 'customername', 'client', 'party', 'name'] },
      { key: 'customer_phone', label: 'Customer phone', hint: 'Used to match first', aliases: ['phone', 'mobile', 'contactno'] },
      { key: 'property_title', label: 'Property', hint: 'Matched by title', aliases: ['property', 'propertyname', 'site'] },
      { key: 'deal_type', label: 'Deal type', required: true, hint: 'sale or rent', aliases: ['dealtype', 'type', 'transactiontype'] },
      { key: 'deal_value', label: 'Deal value', hint: 'For sale deals', aliases: ['dealvalue', 'saleprice', 'value', 'amount'] },
      { key: 'agreed_rent', label: 'Agreed rent', hint: 'For rent deals', aliases: ['agreedrent', 'rent', 'monthlyrent'] },
      { key: 'fee_amount', label: 'Agency fee', required: true, aliases: ['fee', 'brokerage', 'commission', 'feeamount', 'payablebrokerage'] },
      { key: 'payment_window_days', label: 'Payment window (days)', aliases: ['window', 'paymentwindow', 'days', 'creditdays', 'terms'] },
      { key: 'closed_on', label: 'Closed on', aliases: ['closedon', 'date', 'dealdate', 'invoicedate', 'closingdate'] },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'remark', 'remarks', 'comment'] },
    ],
  },
]

export function entityByKey(key: string): ImportEntity | undefined {
  return IMPORT_ENTITIES.find((e) => e.key === key)
}
