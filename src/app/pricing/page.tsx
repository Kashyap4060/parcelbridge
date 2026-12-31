import Link from 'next/link'
import { ArrowsPointingOutIcon, CurrencyRupeeIcon, ScaleIcon, TruckIcon } from '@heroicons/react/24/outline'
import { rupees } from '@/lib/format'
import { priceParcel, RATES } from '@/lib/pricing'
import { CARRIER_SHARE } from '@/lib/rules'

// Everything on this page comes from the same rates and formula the app charges with.
const rate = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`
const parts = [
  { icon: CurrencyRupeeIcon, title: 'Base fee', price: rate(RATES.base), unit: 'per parcel' },
  { icon: TruckIcon, title: 'Distance', price: rate(RATES.perKm), unit: 'per km' },
  { icon: ScaleIcon, title: 'Weight', price: rate(RATES.perKg), unit: 'per kg' },
  { icon: ArrowsPointingOutIcon, title: 'Size', price: rate(RATES.perCm), unit: 'per cm of length + width + height' },
]
const examples = [
  { name: 'Documents', weight: 0.5, length: 30, width: 22, height: 3, km: 200 },
  { name: 'Small box', weight: 2, length: 30, width: 20, height: 15, km: 500 },
  { name: 'Large box', weight: 8, length: 50, width: 40, height: 30, km: 1400 },
].map(e => ({ ...e, fee: priceParcel(e, e.km).totalFee }))
const share = `${Math.round(CARRIER_SHARE * 100)}%`

export default function Pricing() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Navigation */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">PB</span>
              </div>
              <span className="text-xl font-bold text-blue-600">Parcel Bridge</span>
            </Link>
            <div className="flex items-center space-x-4">
              <Link href="/auth/login" className="text-gray-500 hover:text-blue-600">
                Login
              </Link>
              <Link href="/auth/signup" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-500">
                Sign Up
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="bg-gradient-to-br from-blue-50 to-indigo-100 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-5xl font-bold text-gray-900 mb-6">Simple, Transparent Pricing</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            Pay only for what you use. One price for everyone, with no subscription.
          </p>
        </div>
      </div>

      {/* Rates */}
      <div className="py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-8">What you pay</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            {parts.map(({ icon: Icon, title, price, unit }) => (
              <div key={title} className="bg-white border rounded-lg p-6">
                <Icon className="w-10 h-10 text-blue-600 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
                <div className="text-3xl font-bold text-blue-600 mb-2">{price}</div>
                <p className="text-gray-600 text-sm">{unit}</p>
              </div>
            ))}
          </div>
          <p className="text-center text-gray-600 mt-6">Add the four together to get your delivery fee.</p>
        </div>
      </div>

      {/* Examples */}
      <div className="py-16 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-8">Example prices</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-gray-900">
              <thead>
                <tr className="border-b text-sm text-gray-600">
                  <th className="py-3 pr-4 font-medium">Parcel</th>
                  <th className="py-3 pr-4 font-medium">Distance</th>
                  <th className="py-3 pr-4 font-medium text-right">You pay</th>
                  <th className="py-3 font-medium text-right">Carrier earns</th>
                </tr>
              </thead>
              <tbody>
                {examples.map(e => (
                  <tr key={e.name} className="border-b">
                    <td className="py-4 pr-4"><span className="font-semibold">{e.name}</span><span className="block text-sm text-gray-600">{e.weight} kg, {e.length} × {e.width} × {e.height} cm</span></td>
                    <td className="py-4 pr-4 whitespace-nowrap">{e.km.toLocaleString('en-IN')} km</td>
                    <td className="py-4 pr-4 text-right font-semibold">{rupees(e.fee)}</td>
                    <td className="py-4 text-right font-semibold text-green-700">{rupees(Math.round(e.fee * CARRIER_SHARE * 100) / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Carrier Earnings */}
      <div className="py-16 bg-gray-100">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Carriers earn {share} of every fee</h2>
          <p className="text-lg text-gray-600">We pay your bank account or UPI after each delivery. Longer trips and bigger parcels pay more.</p>
        </div>
      </div>

      {/* FAQ */}
      <div className="py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 text-center mb-12">Pricing FAQ</h2>
          <div className="space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                How is the delivery fee calculated?
              </h3>
              <p className="text-gray-600">
                We add a {rate(RATES.base)} base fee, {rate(RATES.perKm)} per km, {rate(RATES.perKg)} per kg, and {rate(RATES.perCm)} per cm of length, width and height added together. You see the exact fee before you pay.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Are there any hidden charges?
              </h3>
              <p className="text-gray-600">
                No hidden charges! The price you see is the price you pay. We believe in transparent pricing 
                with no surprise fees.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                When do I pay for the delivery?
              </h3>
              <p className="text-gray-600">
                You pay by UPI or card when you book. We then find a carrier, and pay them only after the parcel is delivered.
              </p>
            </div>
            
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Can I get a refund if delivery fails?
              </h3>
              <p className="text-gray-600">
                Yes. You get a full refund to your original payment method, which usually takes 8 to 12 working days.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-16 bg-blue-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-bold text-white mb-4">Ready to send a parcel?</h2>
          <p className="text-xl text-blue-100 mb-8">
            Create an account and see your exact price before you pay
          </p>
          <div className="space-x-4">
            <Link 
              href="/auth/signup" 
              className="bg-white text-blue-600 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 inline-block"
            >
              Create account
            </Link>
            <Link 
              href="/contact" 
              className="bg-blue-500 text-white px-8 py-3 rounded-lg font-semibold hover:bg-blue-400 inline-block"
            >
              Contact us
            </Link>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p>&copy; 2025 Parcel Bridge. All rights reserved.</p>
        </div>
      </footer>
    </main>
  )
}




