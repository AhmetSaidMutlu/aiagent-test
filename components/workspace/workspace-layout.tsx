'use client'

import React from "react"

import { useState } from 'react'
import { Sidebar } from './sidebar'
import { AIChatPanel } from './ai-chat-panel'
import { Button } from '@/components/ui/button'
import { MessageSquare, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface WorkspaceLayoutProps {
  children: React.ReactNode
}

export function WorkspaceLayout({ children }: WorkspaceLayoutProps) {
  const [isChatOpen, setIsChatOpen] = useState(false)

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 items-center justify-between border-b border-border px-6">
          <h1 className="text-lg font-semibold text-foreground">Workspace</h1>
          <Button
            variant={isChatOpen ? 'secondary' : 'default'}
            size="sm"
            onClick={() => setIsChatOpen(!isChatOpen)}
            className="gap-2"
          >
            {isChatOpen ? (
              <>
                <X className="h-4 w-4" />
                Close AI
              </>
            ) : (
              <>
                <MessageSquare className="h-4 w-4" />
                AI Assistant
              </>
            )}
          </Button>
        </header>
        <div className="flex flex-1 overflow-hidden">
          <main
            className={cn(
              'flex-1 overflow-auto p-6 transition-all duration-300',
              isChatOpen ? 'mr-96' : ''
            )}
          >
            {children}
          </main>
          <div
            className={cn(
              'fixed right-0 top-16 h-[calc(100vh-4rem)] w-96 transform border-l border-border bg-card transition-transform duration-300',
              isChatOpen ? 'translate-x-0' : 'translate-x-full'
            )}
          >
            <AIChatPanel />
          </div>
        </div>
      </div>
    </div>
  )
}
