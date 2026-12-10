import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function App() {
  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold">Rootine</h1>
      <Card className="mt-4 max-w-sm">
        <CardHeader>
          <CardTitle>Component check</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" placeholder="you@example.com" />
          <Alert variant="destructive">
            <AlertTitle>Alert</AlertTitle>
            <AlertDescription>Placeholder, removed in step 8.</AlertDescription>
          </Alert>
          <Button>Button</Button>
        </CardContent>
      </Card>
    </main>
  )
}

export default App
