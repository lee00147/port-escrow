use anchor_lang::prelude::*;

use crate::{error::EscrowError, state::*, *};

#[derive(Accounts)]
pub struct RegisterProfile<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,

    #[account(
        init,
        payer = wallet,
        space = 8 + UserProfile::INIT_SPACE,
        seeds = [PROFILE_SEED, wallet.key().as_ref()],
        bump
    )]
    pub profile: Account<'info, UserProfile>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_profile(ctx: Context<RegisterProfile>, role: Role, name: String, org: String) -> Result<()> {
    let name = name.trim().to_string();
    let org = org.trim().to_string();
    require!(!name.is_empty() && name.len() <= MAX_NAME_LEN, EscrowError::InvalidName);
    require!(org.len() <= MAX_ORG_LEN, EscrowError::InvalidOrg);

    let p = &mut ctx.accounts.profile;
    p.wallet = ctx.accounts.wallet.key();
    p.role = role;
    p.name = name;
    p.org = org;
    p.created_at = Clock::get()?.unix_timestamp;
    p.bump = ctx.bumps.profile;
    msg!("profile registered: {:?}", role);
    Ok(())
}
