/**
 * Where the purchased units are shipped.
 *
 * Captured on the transaction at checkout time and copied onto the Delivery
 * once the payment is approved, so a later edit to the customer's profile
 * cannot retroactively reroute a shipment that already happened.
 */
export interface DeliveryAddress {
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
}
