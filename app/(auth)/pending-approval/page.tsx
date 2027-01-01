'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/client'
import { Hourglass } from 'lucide-react'

export default function PendingApprovalPage() {
  const router = useRouter()

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <Card className="w-full max-w-sm shadow-lg text-center">
      <CardHeader className="space-y-1">
        <Image src="/kamay-aral-logo.png" alt="Kamay-Aral" width={80} height={80} className="mx-auto mb-2 h-20 w-20 object-contain" />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
          <Hourglass className="h-7 w-7 text-amber-600" />
        </div>
        <CardTitle className="text-xl font-bold">Pending approval</CardTitle>
        <CardDescription>
          Your teacher account is still waiting on admin approval. Check back later, or contact your admin if this is taking a while.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" className="w-full" onClick={handleSignOut}>
          Sign out
        </Button>
      </CardContent>
    </Card>
  )
}
