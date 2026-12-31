import { ChevronRight, File, Folder, FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { TreeNode } from './files'

type Props = {
  nodes: TreeNode[]
  expanded: Set<string>
  selected?: string
  onToggle: (path: string) => void
  onOpen: (path: string) => void
}

export function FileTree({ depth = 0, ...props }: Props & { depth?: number }) {
  const { nodes, expanded, selected, onToggle, onOpen } = props
  return (
    <ul>
      {nodes.map((node) => {
        const open = expanded.has(node.path)
        const Icon = node.children ? (open ? FolderOpen : Folder) : File
        return (
          <li key={node.path}>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                'w-full justify-start rounded-none font-normal focus-visible:ring-inset',
                node.path === selected && 'bg-muted',
              )}
              style={{ paddingLeft: 8 + depth * 12 }}
              aria-expanded={node.children ? open : undefined}
              aria-current={node.path === selected || undefined}
              title={node.path}
              onClick={() => (node.children ? onToggle(node.path) : onOpen(node.path))}
            >
              <ChevronRight
                className={cn('transition-transform', open && 'rotate-90', !node.children && 'invisible')}
              />
              <Icon className="text-muted-foreground" />
              <span className="truncate">{node.name}</span>
            </Button>
            {node.children && open && <FileTree {...props} nodes={node.children} depth={depth + 1} />}
          </li>
        )
      })}
    </ul>
  )
}
