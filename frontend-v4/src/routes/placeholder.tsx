import { Construction } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/app/page'

/** 아직 v4로 옮기지 않은 화면 */
export function Placeholder({ title, back }: { title: string; back?: string | true }) {
  return (
    <>
      <PageHeader title={title} back={back} />
      <EmptyState icon={<Construction />} title="v4로 옮기는 중이에요">기존 화면(localhost:8080)에서 쓸 수 있어요</EmptyState>
    </>
  )
}
