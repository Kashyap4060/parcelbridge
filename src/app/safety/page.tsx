import Link from 'next/link'
import { 
  ShieldCheckIcon, 
  IdentificationIcon, 
  LockClosedIcon,
  EyeIcon,
  PhoneIcon,
  CurrencyRupeeIcon,
  DocumentCheckIcon,
  TicketIcon
} from '@heroicons/react/24/outline'

export default function Safety() {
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
          <ShieldCheckIcon className="w-16 h-16 text-blue-600 mx-auto mb-6" />
          <h1 className="text-5xl font-bold text-gray-900 mb-6">How We Protect Your Parcel</h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            The checks we make before, during and after every delivery
          </p>
        </div>
      </div>

      {/* Security Features Grid */}
      <div className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">How We Keep You Safe</h2>
            <p className="text-xl text-gray-600">What happens at each step</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {/* Identity Verification */}
            <div className="bg-white rounded-lg p-6 shadow-sm text-center">
              <IdentificationIcon className="w-12 h-12 text-blue-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Identity Verification</h3>
              <p className="text-gray-600">
                Every carrier must verify their Aadhaar before they can accept a parcel.
              </p>
            </div>

            {/* OTP Security */}
            <div className="bg-white rounded-lg p-6 shadow-sm text-center">
              <LockClosedIcon className="w-12 h-12 text-green-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Delivery Code</h3>
              <p className="text-gray-600">
                Each parcel has a one-time code. The carrier needs it from your receiver to complete the delivery.
              </p>
            </div>

            {/* Status updates */}
            <div className="bg-white rounded-lg p-6 shadow-sm text-center">
              <EyeIcon className="w-12 h-12 text-purple-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Status Updates</h3>
              <p className="text-gray-600">
                See when your parcel is accepted, picked up and delivered.
              </p>
            </div>

            {/* Support */}
            <div className="bg-white rounded-lg p-6 shadow-sm text-center">
              <PhoneIcon className="w-12 h-12 text-red-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 mb-3">Support</h3>
              <p className="text-gray-600">
                If something goes wrong with a delivery, contact us and we will look into it.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Financial Protection */}
      <div className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 max-w-3xl mx-auto">
            <div>
              <CurrencyRupeeIcon className="w-16 h-16 text-green-600 mb-6" />
              <h2 className="text-4xl font-bold text-gray-900 mb-6">Financial Protection</h2>
              <div className="space-y-6">
                <div className="flex items-start space-x-4">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Carriers Paid After Delivery</h3>
                    <p className="text-gray-600">
                      A carrier is paid only after your receiver gives them the delivery code.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-4">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Full Refunds</h3>
                    <p className="text-gray-600">
                      If delivery fails, or you cancel before a carrier accepts, your fee goes back to your original payment method.
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-4">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Carrier Deposits</h3>
                    <p className="text-gray-600">
                      Every carrier pays a ₹300 deposit for each parcel. They get it back after delivering it, and can lose it if they cancel late, do not turn up, or lose the parcel.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            
          </div>
        </div>
      </div>

      {/* Verification Process */}
      <div className="py-16 bg-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">Before a Carrier Can Accept a Parcel</h2>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <IdentificationIcon className="w-8 h-8 text-blue-600" />
              </div>
              <div className="bg-blue-600 text-white rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-4 text-sm font-bold">1</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Aadhaar</h3>
              <p className="text-gray-600 text-sm">They verify their Aadhaar</p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <TicketIcon className="w-8 h-8 text-green-600" />
              </div>
              <div className="bg-green-600 text-white rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-4 text-sm font-bold">2</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Train ticket</h3>
              <p className="text-gray-600 text-sm">We check the PNR of their journey</p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <DocumentCheckIcon className="w-8 h-8 text-purple-600" />
              </div>
              <div className="bg-purple-600 text-white rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-4 text-sm font-bold">3</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Payout details</h3>
              <p className="text-gray-600 text-sm">They give us their PAN and bank or UPI details</p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CurrencyRupeeIcon className="w-8 h-8 text-yellow-600" />
              </div>
              <div className="bg-yellow-600 text-white rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-4 text-sm font-bold">4</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Deposit</h3>
              <p className="text-gray-600 text-sm">They pay a ₹300 deposit for each parcel</p>
            </div>
          </div>
        </div>
      </div>

      {/* Safety Guidelines */}
      <div className="py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-4xl font-bold text-gray-900 text-center mb-12">Safety Guidelines</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* For Senders */}
            <div className="bg-white rounded-lg p-8 shadow-sm">
              <h3 className="text-2xl font-semibold text-gray-900 mb-6">For Senders</h3>
              <ul className="space-y-4">
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Never send prohibited items (cash, jewelry, electronics over ₹10,000)</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Pack items securely with proper wrapping and cushioning</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Check the carrier&apos;s name and ID before you hand over the parcel</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Keep receipts and photos of packages as backup</span>
                </li>
              </ul>
            </div>

            {/* For Carriers */}
            <div className="bg-white rounded-lg p-8 shadow-sm">
              <h3 className="text-2xl font-semibold text-gray-900 mb-6">For Carriers</h3>
              <ul className="space-y-4">
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Check what is inside the package before you accept it</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Keep packages secure during travel, avoid tampering</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Contact support immediately if any issues arise</span>
                </li>
                <li className="flex items-start space-x-3">
                  <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                  <span className="text-gray-700">Hand over the parcel only when the receiver gives you the delivery code</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Problems */}
      <div className="py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <PhoneIcon className="w-12 h-12 text-blue-600 mx-auto mb-6" />
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Something wrong with a delivery?</h2>
          <p className="text-lg text-gray-600">
            <Link href="/contact" className="text-blue-600 underline">Contact us</Link> with your parcel number. If anyone is in danger, call 112 first.
          </p>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-16 bg-blue-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-bold text-white mb-4">Ready to send a parcel?</h2>
          <p className="text-xl text-blue-100 mb-8">
            Create an account and see your price before you pay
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
              Learn More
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




